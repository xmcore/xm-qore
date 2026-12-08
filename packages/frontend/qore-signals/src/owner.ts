import type { CleanupFn, Context, ErrorHandler, Owner } from './types'

let nextOwnerId = 1
let currentOwner: Owner | null = null

export function getOwner(): Owner | null {
  return currentOwner
}

export function setCurrentOwner(owner: Owner | null): Owner | null {
  const prev = currentOwner
  currentOwner = owner
  return prev
}

export function createOwnerNode(parent: Owner | null, childrenForbidden = false): Owner {
  const node: Owner = {
    id: nextOwnerId++,
    parent,
    children: null,
    cleanups: null,
    errorHandlers: null,
    context: null,
    disposed: false,
    childrenForbidden,
  }
  if (parent && !parent.disposed) {
    if (!parent.children) parent.children = []
    parent.children.push(node)
  }
  return node
}

export function getSafeOwner(): Owner | null {
  let cur = currentOwner
  while (cur) {
    if (!cur.childrenForbidden) return cur
    cur = cur.parent
  }
  return null
}

export function cleanOwner(owner: Owner): void {
  if (owner.children) {
    for (let i = owner.children.length - 1; i >= 0; i--) {
      disposeOwner(owner.children[i])
    }
    owner.children = null
  }

  if (owner.cleanups) {
    for (let i = owner.cleanups.length - 1; i >= 0; i--) {
      try {
        owner.cleanups[i]()
      } catch (err) {
        console.error('[Qore Cleanup Error]', err)
      }
    }
    owner.cleanups = null
  }
}

export function disposeOwner(owner: Owner): void {
  if (owner.disposed) return
  owner.disposed = true
  cleanOwner(owner)
}

export function createRoot<T>(fn: (dispose: () => void) => T): T {
  const root = createOwnerNode(currentOwner)
  const prev = setCurrentOwner(root)
  try {
    return fn(() => disposeOwner(root))
  } finally {
    setCurrentOwner(prev)
  }
}

export function runWithOwner<T>(owner: Owner | null, fn: () => T): T {
  const prev = setCurrentOwner(owner)
  try {
    return fn()
  } finally {
    setCurrentOwner(prev)
  }
}

export function onCleanup(fn: CleanupFn): void {
  if (!currentOwner || currentOwner.disposed) return
  if (!currentOwner.cleanups) currentOwner.cleanups = []
  currentOwner.cleanups.push(fn)
}

export function onError(fn: ErrorHandler): void {
  if (!currentOwner || currentOwner.disposed) return
  if (!currentOwner.errorHandlers) currentOwner.errorHandlers = []
  currentOwner.errorHandlers.push(fn)
}

/**
 * 沿 Owner 树向上冒泡异常；若存在 ErrorBoundary 则由其接管，否则抛出
 */
export function handleError(err: unknown, owner: Owner | null = currentOwner): void {
  let cur = owner
  while (cur) {
    if (cur.errorHandlers && cur.errorHandlers.length > 0) {
      const handlers = cur.errorHandlers
      for (let i = handlers.length - 1; i >= 0; i--) {
        const prev = setCurrentOwner(null)
        try {
          handlers[i](err)
          return
        } catch (inner) {
          err = inner
        } finally {
          setCurrentOwner(prev)
        }
      }
    }
    cur = cur.parent
  }
  throw err
}

export function createContext<T>(defaultValue?: T): Context<T> {
  const id = Symbol('qore.context')
  const Provider = (props: { value: T; children: unknown }): unknown => {
    const owner = createOwnerNode(currentOwner)
    owner.context = { [id]: props.value }
    const prev = setCurrentOwner(owner)
    try {
      return props.children
    } finally {
      setCurrentOwner(prev)
    }
  }
  Provider.id = id
  Provider.defaultValue = defaultValue as T
  return Provider as Context<T>
}

export function useContext<T>(context: Context<T>): T {
  let cur = currentOwner
  while (cur) {
    if (cur.context && Object.prototype.hasOwnProperty.call(cur.context, context.id)) {
      return cur.context[context.id] as T
    }
    cur = cur.parent
  }
  return context.defaultValue
}
