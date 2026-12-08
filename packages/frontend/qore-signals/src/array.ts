import { createOwnerNode, disposeOwner, getOwner, onCleanup, setCurrentOwner } from './owner'
import { createSignal } from './signal'
import type { Accessor, Owner, Setter } from './types'

export interface MapArrayOptions<T> {
  keyed?: boolean | ((item: T) => unknown)
  fallback?: () => unknown
}

let uniqueIdCounter = 1

export function createUniqueId(): string {
  return `qore-${uniqueIdCounter++}`
}

export function omit<T extends object, K extends keyof T>(
  props: T,
  ...keys: K[]
): Omit<T, K> {
  const excluded = new Set<PropertyKey>(keys)
  const result = {} as Record<PropertyKey, unknown>
  const descriptors = Object.getOwnPropertyDescriptors(props)
  for (const key of Reflect.ownKeys(descriptors)) {
    if (!excluded.has(key)) {
      Object.defineProperty(result, key, descriptors[key as keyof typeof descriptors])
    }
  }
  return result as Omit<T, K>
}

interface NonKeyedSlot<T, U> {
  setItem: Setter<T>
  owner: Owner
  mapped: U
}

export function mapArray<T, U>(
  list: Accessor<readonly T[] | undefined | null | false>,
  mapFn: (item: Accessor<T> | T, index: Accessor<number> | number) => U,
  options?: MapArrayOptions<T>,
): Accessor<U[]> {
  const parentOwner = getOwner()
  const safeMapFn = typeof mapFn === 'function' ? mapFn : () => mapFn as unknown as U
  const isNonKeyed = options?.keyed === false

  if (isNonKeyed) {
    const slots: Array<NonKeyedSlot<T, U>> = []
    onCleanup(() => {
      for (const s of slots) disposeOwner(s.owner)
      slots.length = 0
    })

    return () => {
      const items = list() || []
      const len = items.length

      while (slots.length > len) {
        const removed = slots.pop()!
        disposeOwner(removed.owner)
      }

      for (let i = 0; i < len; i++) {
        const val = items[i]
        if (i < slots.length) {
          slots[i].setItem(() => val)
        } else {
          const slotOwner = createOwnerNode(parentOwner)
          const prev = setCurrentOwner(slotOwner)
          try {
            const [itemGetter, setItem] = createSignal(val, { ownedWrite: true, sync: true })
            const mapped = (safeMapFn as (item: Accessor<T>, index: number) => U)(itemGetter, i)
            slots.push({ setItem, owner: slotOwner, mapped })
          } finally {
            setCurrentOwner(prev)
          }
        }
      }

      return slots.map((s) => s.mapped)
    }
  }

  // 默认键控/引用模式（keyed=fn 时 item 也为 Accessor<T>，与 SolidJS 2.0 对齐）
  const hasKeyFn = typeof options?.keyed === 'function'
  const keySelector = hasKeyFn ? (options!.keyed as (item: T) => unknown) : (item: T) => item
  let cache = new Map<
    unknown,
    { owner: Owner; mapped: U; setIndex: Setter<number>; setItem?: Setter<T> }
  >()

  onCleanup(() => {
    for (const entry of cache.values()) disposeOwner(entry.owner)
    cache.clear()
  })

  return () => {
    const items = list() || []
    const nextCache = new Map<
      unknown,
      { owner: Owner; mapped: U; setIndex: Setter<number>; setItem?: Setter<T> }
    >()
    const result: U[] = new Array(items.length)

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const key = keySelector(item)
      const existing = cache.get(key)
      if (existing) {
        existing.setIndex(i)
        existing.setItem?.(() => item)
        nextCache.set(key, existing)
        cache.delete(key)
        result[i] = existing.mapped
      } else {
        const itemOwner = createOwnerNode(parentOwner)
        const prev = setCurrentOwner(itemOwner)
        try {
          const [idxGetter, setIdx] = createSignal(i, { ownedWrite: true, sync: true })
          if (hasKeyFn) {
            const [itemGetter, setItem] = createSignal(item, { ownedWrite: true, sync: true })
            const mapped = (safeMapFn as (item: Accessor<T>, index: Accessor<number>) => U)(
              itemGetter,
              idxGetter,
            )
            nextCache.set(key, { owner: itemOwner, mapped, setIndex: setIdx, setItem })
            result[i] = mapped
          } else {
            const mapped = (safeMapFn as (item: T, index: Accessor<number>) => U)(item, idxGetter)
            nextCache.set(key, { owner: itemOwner, mapped, setIndex: setIdx })
            result[i] = mapped
          }
        } finally {
          setCurrentOwner(prev)
        }
      }
    }

    for (const stale of cache.values()) {
      disposeOwner(stale.owner)
    }
    cache = nextCache
    return result
  }
}
