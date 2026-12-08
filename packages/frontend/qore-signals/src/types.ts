export type Accessor<T> = () => T
export type Setter<T> = {
  (value: T | ((prev: T) => T)): T
}

export interface SignalOptions<T> {
  equals?: false | ((prev: T, next: T) => boolean)
  ownedWrite?: boolean
  sync?: boolean
  name?: string
}

export type CleanupFn = () => void

export type ErrorHandler = (err: unknown) => void

export interface Owner {
  id: number
  parent: Owner | null
  children: Owner[] | null
  cleanups: CleanupFn[] | null
  errorHandlers: ErrorHandler[] | null
  context: Record<symbol, unknown> | null
  disposed: boolean
  childrenForbidden: boolean
}

export interface Context<T> {
  (props: { value: T; children: unknown }): unknown
  id: symbol
  defaultValue: T
}

export type Store<T> = T
export type StoreSetter<T> = (fn: (draft: T) => void) => void
