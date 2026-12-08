import {
  cleanOwner,
  createOwnerNode,
  disposeOwner,
  getOwner,
  handleError,
  onCleanup,
  setCurrentOwner,
} from './owner'
import { enqueueEffect, type EffectTask } from './scheduler'
import { isCausalTraceEnabled, recordCausalEvent } from './introspect'
import {
  cleanupSources,
  createSignal,
  runWithObserver,
  untrack,
  STATE_CLEAN,
  STATE_DIRTY,
  type ComputationNode,
} from './signal'
import type { Accessor, CleanupFn, Setter } from './types'

/**
 * 两段式 createEffect(compute, apply)：
 * - compute 阶段纯计算并追踪依赖
 * - apply 阶段执行副作用并可返回清理函数
 */
export function createEffect<T>(
  computeOrTuple: (() => T) | [() => T, (value: T, prev: T | undefined) => void | CleanupFn],
  apply?: (value: T, prev: T | undefined) => void | CleanupFn,
): void {
  const compute = Array.isArray(computeOrTuple) ? computeOrTuple[0] : computeOrTuple
  const resolvedApply = Array.isArray(computeOrTuple) ? computeOrTuple[1] : apply
  if (typeof compute !== 'function' || typeof resolvedApply !== 'function') return

  const parentOwner = getOwner()
  if (parentOwner?.childrenForbidden) {
    console.warn('[Qore] createEffect 在禁区作用域被跳过，防止图泄漏')
    return
  }

  const effectOwner = createOwnerNode(parentOwner)
  let prevValue: T | undefined
  let applyCleanup: CleanupFn | void

  const task: EffectTask = {
    get disposed() {
      return effectOwner.disposed
    },
    run() {
      if (effectOwner.disposed || compNode.state === STATE_CLEAN) return
      compNode.update()
    },
  }

  const compNode: ComputationNode = {
    state: STATE_DIRTY,
    sources: new Set(),
    owner: effectOwner,
    onInvalidate() {
      enqueueEffect(task)
    },
    update() {
      if (effectOwner.disposed) return
      cleanupSources(compNode)

      let nextValue: T
      const prevOwner = setCurrentOwner(effectOwner)
      try {
        nextValue = runWithObserver(compNode, compute)
      } catch (err) {
        handleError(err, effectOwner)
        return
      } finally {
        setCurrentOwner(prevOwner)
      }

      compNode.state = STATE_CLEAN

      if (typeof applyCleanup === 'function') {
        try {
          applyCleanup()
        } catch (err) {
          console.error('[Qore Effect Cleanup Error]', err)
        }
        applyCleanup = undefined
      }

      const prevForApply = prevValue
      prevValue = nextValue
      if (isCausalTraceEnabled()) {
        recordCausalEvent('effect:run', 'createEffect', `${String(prevForApply)} -> ${String(nextValue)}`)
      }

      const applyOwner = createOwnerNode(effectOwner, true)
      const prevApplyOwner = setCurrentOwner(applyOwner)
      try {
        const res = runWithObserver(null, () => resolvedApply(nextValue, prevForApply))
        applyCleanup = typeof res === 'function' ? res : undefined
      } catch (err) {
        handleError(err, applyOwner)
      } finally {
        setCurrentOwner(prevApplyOwner)
      }
    },
  }

  onCleanup(() => {
    cleanupSources(compNode)
    if (typeof applyCleanup === 'function') {
      try {
        applyCleanup()
      } catch (err) {
        console.error('[Qore Effect Cleanup Error]', err)
      }
      applyCleanup = undefined
    }
    disposeOwner(effectOwner)
  })

  enqueueEffect(task)
}

/**
 * 单回调自动追踪副作用（允许返回清理函数，禁止内部直接创建子 computation）
 */
export function createTrackedEffect(fn: () => void | CleanupFn): void {
  const parentOwner = getOwner()
  if (!parentOwner) {
    console.warn('[Qore] createTrackedEffect 在无 Owner 作用域被调用，已跳过防泄漏')
    return
  }
  if (parentOwner.childrenForbidden) {
    console.warn('[Qore] createTrackedEffect 在禁区作用域被调用，已跳过防泄漏')
    return
  }

  const effectOwner = createOwnerNode(parentOwner, true)
  let cleanup: CleanupFn | void

  const task: EffectTask = {
    get disposed() {
      return effectOwner.disposed
    },
    run() {
      if (effectOwner.disposed || compNode.state === STATE_CLEAN) return
      compNode.update()
    },
  }

  const compNode: ComputationNode = {
    state: STATE_DIRTY,
    sources: new Set(),
    owner: effectOwner,
    onInvalidate() {
      enqueueEffect(task)
    },
    update() {
      if (effectOwner.disposed) return
      cleanupSources(compNode)

      if (typeof cleanup === 'function') {
        try {
          cleanup()
        } catch (err) {
          console.error('[Qore TrackedEffect Cleanup Error]', err)
        }
        cleanup = undefined
      }

      const prevOwner = setCurrentOwner(effectOwner)
      try {
        const res = runWithObserver(compNode, fn)
        cleanup = typeof res === 'function' ? res : undefined
      } catch (err) {
        handleError(err, effectOwner)
      } finally {
        setCurrentOwner(prevOwner)
      }
      compNode.state = STATE_CLEAN
    },
  }

  onCleanup(() => {
    cleanupSources(compNode)
    if (typeof cleanup === 'function') {
      try {
        cleanup()
      } catch (err) {
        console.error('[Qore TrackedEffect Cleanup Error]', err)
      }
      cleanup = undefined
    }
    disposeOwner(effectOwner)
  })

  enqueueEffect(task)
}

export function onSettled(fn: () => void | CleanupFn): void {
  const parentOwner = getOwner()
  const settledOwner = createOwnerNode(parentOwner, true)
  let cleanup: CleanupFn | void

  const task: EffectTask = {
    get disposed() {
      return settledOwner.disposed
    },
    run() {
      if (settledOwner.disposed) return
      const prev = setCurrentOwner(settledOwner)
      try {
        const res = runWithObserver(null, fn)
        cleanup = typeof res === 'function' ? res : undefined
      } finally {
        setCurrentOwner(prev)
      }
    },
  }

  onCleanup(() => {
    if (typeof cleanup === 'function') {
      try {
        cleanup()
      } catch (err) {
        console.error('[Qore onSettled Cleanup Error]', err)
      }
      cleanup = undefined
    }
    disposeOwner(settledOwner)
  })

  enqueueEffect(task)
}

/**
 * 长列表 O(N) -> O(1) 选态优化器：仅在选中态翻转的对应 key 上触发局部更新
 */
export function createSelector<T, U = T>(
  source: Accessor<T>,
  fn: (key: U, value: T) => boolean = (a, b) => Object.is(a, b),
): (key: U) => boolean {
  const subs = new Map<U, [Accessor<boolean>, Setter<boolean>]>()
  let prev: T = untrack(source)

  createEffect(
    () => source(),
    (next) => {
      if (!Object.is(prev, next)) {
        for (const [key, [, setVal]] of subs.entries()) {
          const wasSelected = fn(key, prev)
          const isSelected = fn(key, next)
          if (wasSelected !== isSelected) {
            setVal(isSelected)
          }
        }
        prev = next
      }
    },
  )

  return (key: U) => {
    let entry = subs.get(key)
    if (!entry) {
      entry = createSignal(fn(key, prev), { ownedWrite: true })
      subs.set(key, entry)
      onCleanup(() => {
        subs.delete(key)
      })
    }
    return entry[0]()
  }
}
