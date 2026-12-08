export interface Location {
  pathname: string
  search: string
  hash: string
  state: unknown
  key: string
}

export type Params = Record<string, string>

export interface RouteSectionProps<T = unknown> {
  params: Params
  location: Location
  data?: T
  children?: unknown
}

export interface RouteDefinition {
  path: string
  component?: (props: RouteSectionProps) => unknown
  children?: RouteDefinition[] | unknown
}

export interface HistoryAdapter {
  location: () => Location
  push: (to: string, state?: unknown) => void
  replace: (to: string, state?: unknown) => void
  go: (delta: number) => void
  listen: (listener: (loc: Location) => void) => () => void
  utils?: Record<string, unknown>
}

export function readWindowLocation(): Location {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '', hash: '', state: null, key: 'ssr' }
  }
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
    state: window.history.state ?? null,
    key: String(Date.now()),
  }
}

export function createBrowserHistory(): HistoryAdapter {
  return {
    location: readWindowLocation,
    push(to: string, state?: unknown) {
      if (typeof window === 'undefined') return
      window.history.pushState(state ?? null, '', to)
      window.dispatchEvent(new PopStateEvent('popstate'))
    },
    replace(to: string, state?: unknown) {
      if (typeof window === 'undefined') return
      window.history.replaceState(state ?? null, '', to)
      window.dispatchEvent(new PopStateEvent('popstate'))
    },
    go(delta: number) {
      if (typeof window === 'undefined') return
      window.history.go(delta)
    },
    listen(listener: (loc: Location) => void) {
      if (typeof window === 'undefined') return () => {}
      const onChange = (): void => listener(readWindowLocation())
      window.addEventListener('popstate', onChange)
      window.addEventListener('hashchange', onChange)
      return () => {
        window.removeEventListener('popstate', onChange)
        window.removeEventListener('hashchange', onChange)
      }
    },
    utils: {},
  }
}

export function browserHistory(): HistoryAdapter {
  return createBrowserHistory()
}

function normalizePath(path: string): string[] {
  const clean = path.split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '')
  return clean ? clean.split('/') : []
}

function joinPath(parent: string, child: string): string {
  if (!parent || parent === '/') return child.startsWith('/') ? child : `/${child}`
  if (!child || child === '/') return parent
  return `${parent.replace(/\/+$/, '')}/${child.replace(/^\/+/, '')}`
}

export interface FlatRoute {
  path: string
  chain: Array<(props: RouteSectionProps) => unknown>
}

export function normalizeRoutes(input: unknown): RouteDefinition[] {
  if (!input) return []
  if (Array.isArray(input)) return input.flatMap(normalizeRoutes)
  if (typeof input === 'object' && 'path' in (input as Record<string, unknown>)) {
    return [input as RouteDefinition]
  }
  return []
}

export function flattenRoutes(
  input: unknown,
  parentPath = '',
  parentChain: Array<(props: RouteSectionProps) => unknown> = [],
): FlatRoute[] {
  if (!input) return []
  if (Array.isArray(input)) {
    return input.flatMap((item) => flattenRoutes(item, parentPath, parentChain))
  }
  if (typeof input === 'object' && 'path' in (input as Record<string, unknown>)) {
    const def = input as RouteDefinition
    const fullPath = joinPath(parentPath, def.path || '/')
    const chain = def.component ? [...parentChain, def.component] : parentChain
    const children = normalizeRoutes(def.children)
    if (children.length > 0) {
      const nested = flattenRoutes(children, fullPath, chain)
      return def.component ? [...nested, { path: fullPath, chain }] : nested
    }
    return [{ path: fullPath, chain }]
  }
  return []
}

export function matchSegments(pattern: string, pathname: string): { matched: boolean; params: Params } {
  if (pattern === '*' || pattern === '/*') {
    return { matched: true, params: { '*': pathname.replace(/^\/+/, '') } }
  }
  const patSegs = normalizePath(pattern)
  const pathSegs = normalizePath(pathname)
  const params: Params = {}

  for (let i = 0; i < patSegs.length; i++) {
    const seg = patSegs[i]
    if (seg.startsWith('*')) {
      const key = seg.slice(1) || '*'
      params[key] = pathSegs.slice(i).join('/')
      return { matched: true, params }
    }
    if (i >= pathSegs.length) return { matched: false, params: {} }
    if (seg.startsWith(':')) {
      params[seg.slice(1)] = decodeURIComponent(pathSegs[i])
    } else if (seg !== pathSegs[i]) {
      return { matched: false, params: {} }
    }
  }

  if (patSegs.length !== pathSegs.length) return { matched: false, params: {} }
  return { matched: true, params }
}
