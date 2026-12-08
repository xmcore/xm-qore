import { createOwnerNode, getOwner } from './owner'
import type { Owner } from './types'

export const $REFRESH = Symbol('qore.refresh')

export function storePath<T>(target: T, ..._path: unknown[]): T {
  return target
}

export function storeHasOptimisticFamily(): boolean {
  return false
}

export function storeIsShallow(): boolean {
  return false
}

export function mergeSources<T>(...sources: T[]): T {
  return sources[0]
}

export function createOwner(parent: Owner | null = getOwner()): Owner {
  return createOwnerNode(parent)
}
