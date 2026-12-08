import { enqueueCommit } from './scheduler'
import { assertWritable, markSubscribers, STATE_DIRTY, trackSource, type SourceNode } from './signal'
import type { Store, StoreSetter } from './types'

const RAW_SYMBOL = Symbol('qore.store.raw')

interface StoreMeta {
  sources: Map<PropertyKey, SourceNode>
}

interface TouchedProp {
  obj: object
  prop: PropertyKey
  before: unknown
  hadBefore: boolean
}

const metaMap = new WeakMap<object, StoreMeta>()

function getMeta(target: object): StoreMeta {
  let meta = metaMap.get(target)
  if (!meta) {
    meta = { sources: new Map() }
    metaMap.set(target, meta)
  }
  return meta
}

function getKeySource(target: object, key: PropertyKey): SourceNode {
  const meta = getMeta(target)
  let src = meta.sources.get(key)
  if (!src) {
    src = { subscribers: new Set() }
    meta.sources.set(key, src)
  }
  return src
}

function isObject(val: unknown): val is object {
  return typeof val === 'object' && val !== null
}

function unwrap<T>(val: T): T {
  if (isObject(val)) {
    const raw = (val as Record<symbol, unknown>)[RAW_SYMBOL]
    if (raw !== undefined) return raw as T
  }
  return val
}

function createReadProxy<T extends object>(target: T): T {
  const raw = unwrap(target)
  return new Proxy(raw, {
    get(obj, prop, receiver) {
      if (prop === RAW_SYMBOL) return obj
      if (typeof prop === 'symbol') return Reflect.get(obj, prop, receiver)
      trackSource(getKeySource(obj, prop))
      const val = Reflect.get(obj, prop, receiver)
      return isObject(val) ? createReadProxy(val) : val
    },
  })
}

function recordTouch(
  touched: Map<object, Map<PropertyKey, TouchedProp>>,
  obj: object,
  prop: PropertyKey,
): void {
  let propMap = touched.get(obj)
  if (!propMap) {
    propMap = new Map()
    touched.set(obj, propMap)
  }
  if (!propMap.has(prop)) {
    propMap.set(prop, {
      obj,
      prop,
      before: Reflect.get(obj, prop),
      hadBefore: Reflect.has(obj, prop),
    })
  }
}

function createDraftProxy<T extends object>(
  target: T,
  touched: Map<object, Map<PropertyKey, TouchedProp>>,
): T {
  const raw = unwrap(target)
  return new Proxy(raw, {
    get(obj, prop, receiver) {
      if (prop === RAW_SYMBOL) return obj
      const val = Reflect.get(obj, prop, receiver)
      if (typeof prop === 'symbol') return val
      return isObject(val) ? createDraftProxy(val, touched) : val
    },
    set(obj, prop, value, receiver) {
      const nextVal = unwrap(value)
      recordTouch(touched, obj, prop)
      if (Array.isArray(obj) && prop !== 'length') {
        recordTouch(touched, obj, 'length')
      }
      Reflect.set(obj, prop, nextVal, receiver)
      return true
    },
    deleteProperty(obj, prop) {
      if (Reflect.has(obj, prop)) {
        recordTouch(touched, obj, prop)
        Reflect.deleteProperty(obj, prop)
      }
      return true
    },
  })
}

export function createStore<T extends object>(initialValue: T): [Store<T>, StoreSetter<T>] {
  const rootRaw = unwrap(initialValue)
  const readProxy = createReadProxy(rootRaw)
  const pendingMutations: Array<(draft: T) => void> = []
  let commitScheduled = false

  const staged = {
    commit() {
      commitScheduled = false
      if (pendingMutations.length === 0) return
      const mutations = pendingMutations.splice(0, pendingMutations.length)
      const touched = new Map<object, Map<PropertyKey, TouchedProp>>()
      const draft = createDraftProxy(rootRaw, touched)
      for (const fn of mutations) {
        fn(draft)
      }
      for (const propMap of touched.values()) {
        for (const entry of propMap.values()) {
          const hasAfter = Reflect.has(entry.obj, entry.prop)
          const after = Reflect.get(entry.obj, entry.prop)
          if (entry.hadBefore !== hasAfter || !Object.is(entry.before, after)) {
            markSubscribers(getKeySource(entry.obj, entry.prop), STATE_DIRTY)
          }
        }
      }
    },
  }

  const setStore = ((...args: unknown[]) => {
    assertWritable(false)
    if (args.length === 1) {
      const arg = args[0]
      if (typeof arg === 'function') {
        pendingMutations.push(arg as (draft: T) => void)
      } else if (isObject(arg)) {
        pendingMutations.push((draft) =>
          applyObjectPatch(draft as Record<string, unknown>, arg as Record<string, unknown>),
        )
      }
    } else if (args.length >= 2) {
      pendingMutations.push((draft) => {
        let cur = draft as Record<string, unknown>
        for (let i = 0; i < args.length - 2; i++) {
          const seg = args[i] as string | number
          if (!isObject(cur[seg])) break
          cur = cur[seg] as Record<string, unknown>
        }
        const lastKey = args[args.length - 2] as string | number
        const valOrFn = args[args.length - 1]
        cur[lastKey] =
          typeof valOrFn === 'function'
            ? (valOrFn as (prev: unknown) => unknown)(cur[lastKey])
            : valOrFn
      })
    }
    if (!commitScheduled) {
      commitScheduled = true
      enqueueCommit(staged)
    }
  }) as StoreSetter<T>

  return [readProxy, setStore]
}

function applyObjectPatch(target: Record<string, unknown>, next: Record<string, unknown>): void {
  for (const key of Object.keys(next)) {
    const curVal = target[key]
    const nextVal = next[key]
    if (isObject(curVal) && isObject(nextVal) && !Array.isArray(curVal) && !Array.isArray(nextVal)) {
      applyObjectPatch(curVal as Record<string, unknown>, nextVal as Record<string, unknown>)
    } else if (!Object.is(curVal, nextVal)) {
      target[key] = nextVal
    }
  }
  for (const key of Object.keys(target)) {
    if (!(key in next)) {
      delete target[key]
    }
  }
}

/**
 * 按主键函数对数组草稿执行细粒度差异更新，保留未变元素及其键订阅。
 */
export function reconcile<T>(
  nextList: T[],
  keyFn: (item: T) => unknown,
): (draftList: T[]) => void {
  return (draftList: T[]) => {
    const existingByKey = new Map<unknown, T>()
    for (const item of draftList) {
      existingByKey.set(keyFn(item), item)
    }

    const result: T[] = []
    for (const nextItem of nextList) {
      const k = keyFn(nextItem)
      const matched = existingByKey.get(k)
      if (matched && isObject(matched) && isObject(nextItem)) {
        applyObjectPatch(matched as Record<string, unknown>, nextItem as Record<string, unknown>)
        result.push(matched)
      } else {
        result.push(nextItem)
      }
    }

    draftList.splice(0, draftList.length, ...result)
  }
}
