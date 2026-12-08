import { cleanOwner, getOwner, createOwnerNode, handleError, setCurrentOwner } from './owner'
import { isCausalTraceEnabled, recordCausalEvent } from './introspect'
import { enqueueCommit, enqueueEffect, type EffectTask, type StagedCommit } from './scheduler'
import type { Accessor, Owner, Setter, SignalOptions } from './types'

export const STATE_CLEAN = 0
export const STATE_CHECK = 1
export const STATE_DIRTY = 2

export interface SourceNode {
  subscribers: Set<ComputationNode>
}

export interface ComputationNode {
  state: number
  sources: Set<SourceNode>
  owner: Owner
  update: () => void
  onInvalidate?: () => void
}

let currentObserver: ComputationNode | null = null

export function getObserver(): ComputationNode | null {
  return currentObserver
}

export function untrack<T>(fn: () => T): T {
  const prev = currentObserver
  currentObserver = null
  try {
    return fn()
  } finally {
    currentObserver = prev
  }
}

export function trackSource(source: SourceNode): void {
  if (!currentObserver || currentObserver.owner.disposed) return
  source.subscribers.add(currentObserver)
  currentObserver.sources.add(source)
}

export function cleanupSources(node: ComputationNode): void {
  for (const src of node.sources) {
    src.subscribers.delete(node)
  }
  node.sources.clear()
}

export function markSubscribers(source: SourceNode, state: number): void {
  for (const sub of source.subscribers) {
    if (sub.owner.disposed) {
      source.subscribers.delete(sub)
      continue
    }
    if (sub.state < state) {
      sub.state = state
      sub.onInvalidate?.()
    }
  }
}

export function assertWritable(ownedWrite?: boolean): void {
  if (ownedWrite) return
  const owner = getOwner()
  if (owner && !owner.childrenForbidden && !currentObserver?.owner.disposed) {
    const msg =
      '[REACTIVE_WRITE_IN_OWNED_SCOPE] Writing to reactive state inside an owned scope (component, computation) is not allowed. Move the write outside or set the `ownedWrite` option if this is intentional.'
    // 浏览器端与生产构建降级为警告不白屏；Node/Vitest 测试期保持严格抛错拦截
    if (typeof process === 'undefined' || process.env.NODE_ENV === 'production') {
      console.warn(msg)
      return
    }
    throw new Error(msg)
  }
}

export function createSignal<T>(
  initialValue: T,
  options?: SignalOptions<T>,
): [Accessor<T>, Setter<T>] {
  let value = initialValue
  let pendingValue = initialValue
  let hasPending = false

  const equals =
    options?.equals === false
      ? () => false
      : (options?.equals ?? ((a: T, b: T) => Object.is(a, b)))

  const source: SourceNode = { subscribers: new Set() }

  const staged: StagedCommit = {
    commit() {
      if (!hasPending) return
      const next = pendingValue
      hasPending = false
      if (!equals(value, next)) {
        if (isCausalTraceEnabled()) {
          recordCausalEvent('signal:write', options?.name ?? 'anonymous-signal', `${String(value)} -> ${String(next)}`)
        }
        value = next
        markSubscribers(source, STATE_DIRTY)
      }
    },
  }

  const read: Accessor<T> = () => {
    trackSource(source)
    return value
  }

  const write: Setter<T> = (nextOrFn) => {
    assertWritable(options?.ownedWrite)
    const base = hasPending ? pendingValue : value
    const next =
      typeof nextOrFn === 'function' ? (nextOrFn as (prev: T) => T)(base) : nextOrFn
    if (options?.sync) {
      hasPending = false
      if (!equals(value, next)) {
        if (isCausalTraceEnabled()) {
          recordCausalEvent('signal:write', options?.name ?? 'anonymous-signal', `${String(value)} -> ${String(next)}`)
        }
        value = next
        markSubscribers(source, STATE_DIRTY)
      }
      return next
    }
    pendingValue = next
    hasPending = true
    enqueueCommit(staged)
    return next
  }

  return [read, write]
}

export function createMemo<T>(
  fn: (prev?: T) => T,
  valueOrOptions?: T | SignalOptions<T>,
  maybeOptions?: SignalOptions<T>,
): Accessor<T> {
  let options = maybeOptions
  let hasInitialValue = false
  let value = undefined as unknown as T
  let initialized = false

  if (arguments.length >= 2) {
    const isOptionsObject =
      arguments.length === 2 &&
      typeof valueOrOptions === 'object' &&
      valueOrOptions !== null &&
      !Array.isArray(valueOrOptions) &&
      ('equals' in valueOrOptions || 'sync' in valueOrOptions || 'name' in valueOrOptions)
    if (isOptionsObject) {
      options = valueOrOptions as SignalOptions<T>
    } else {
      hasInitialValue = true
      value = valueOrOptions as T
    }
  }

  const equals =
    options?.equals === false
      ? () => false
      : (options?.equals ?? ((a: T, b: T) => Object.is(a, b)))

  const selfSource: SourceNode = { subscribers: new Set() }
  const owner = createOwnerNode(getOwner())

  const node: ComputationNode = {
    state: STATE_DIRTY,
    sources: new Set(),
    owner,
    onInvalidate() {
      markSubscribers(selfSource, STATE_CHECK)
    },
    update() {
      if (owner.disposed) return
      cleanupSources(node)
      cleanOwner(owner)
      const prevObs = currentObserver
      const prevOwner = setCurrentOwner(owner)
      currentObserver = node
      let next: T
      try {
        next = fn(initialized || hasInitialValue ? value : undefined)
      } catch (err) {
        handleError(err, owner)
        return
      } finally {
        currentObserver = prevObs
        setCurrentOwner(prevOwner)
      }
      node.state = STATE_CLEAN
      if (!initialized || !equals(value, next)) {
        if (isCausalTraceEnabled()) {
          recordCausalEvent('memo:eval', options?.name ?? 'anonymous-memo')
        }
        value = next
        initialized = true
        markSubscribers(selfSource, STATE_DIRTY)
      }
    },
  }

  const read: Accessor<T> = () => {
    trackSource(selfSource)
    if (node.state !== STATE_CLEAN && !owner.disposed) {
      node.update()
    }
    return value
  }

  return read
}

export function runWithObserver<T>(node: ComputationNode | null, fn: () => T): T {
  const prev = currentObserver
  currentObserver = node
  try {
    return fn()
  } finally {
    currentObserver = prev
  }
}

export function enqueueComputationEffect(task: EffectTask): void {
  enqueueEffect(task)
}
