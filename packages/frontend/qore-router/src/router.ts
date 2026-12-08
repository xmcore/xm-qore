import {
  createContext,
  createMemo,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
} from '@xmcore/qore-signals'
import { createComponent, createElement, insert, setAttribute } from '@xmcore/qore-dom'
import {
  browserHistory,
  createBrowserHistory,
  flattenRoutes,
  matchSegments,
  normalizeRoutes,
  readWindowLocation,
  type FlatRoute,
  type HistoryAdapter,
  type Location,
  type Params,
  type RouteDefinition,
  type RouteSectionProps,
} from './match'

export {
  browserHistory,
  createBrowserHistory,
  type HistoryAdapter,
  type Location,
  type Params,
  type RouteDefinition,
  type RouteSectionProps,
}

export interface NavigateOptions {
  replace?: boolean
  state?: unknown
}

export type NavigateFn = (to: string | number, options?: NavigateOptions) => void

interface RouterContextValue {
  location: Accessor<Location>
  params: Accessor<Params>
  navigate: NavigateFn
}

const RouterContext = createContext<RouterContextValue>()

export interface RouterConfig {
  history?: HistoryAdapter
  base?: string
  routes?: RouteDefinition[]
}

export interface RouterComponentProps {
  root?: (props: RouteSectionProps) => unknown
  children?: unknown
}

export function createRouter(config: RouterConfig): (props?: RouterComponentProps) => unknown {
  const flat = flattenRoutes(config.routes ?? [])
  const base = (config.base || '').replace(/\/+$/, '')

  return function RouterComp(props: RouterComponentProps = {}): unknown {
    const history = config.history ?? createBrowserHistory()
    const [loc, setLoc] = createSignal<Location>(history.location())
    const unlisten = history.listen((next) => setLoc(next))
    onCleanup(unlisten)

    const navigate: NavigateFn = (to, options) => {
      if (typeof to === 'number') {
        history.go(to)
        return
      }
      if (options?.replace) history.replace(to, options?.state)
      else history.push(to, options?.state)
    }

    const matched = createMemo(() => {
      const current = loc()
      const rawPath = current.pathname || '/'
      const pathname = base && rawPath.startsWith(base) ? rawPath.slice(base.length) || '/' : rawPath
      for (const r of flat) {
        const res = matchSegments(r.path, pathname)
        if (res.matched) return { route: r, params: res.params }
      }
      return { route: null as FlatRoute | null, params: {} as Params }
    })

    const ctxValue: RouterContextValue = {
      location: loc,
      params: () => matched().params,
      navigate,
    }

    const rootComp =
      props.root ?? (typeof props.children === 'function' ? (props.children as (p: RouteSectionProps) => unknown) : undefined)

    return createComponent(RouterContext, {
      value: ctxValue,
      get children() {
        const renderLeaf = createMemo(() => {
          const m = matched()
          if (!m.route || m.route.chain.length === 0) return null
          const renderAt = (idx: number): unknown => {
            const Comp = m.route!.chain[idx]
            const hasNext = idx + 1 < m.route!.chain.length
            return createComponent(Comp as unknown as (props: Record<string, unknown>) => unknown, {
              params: m.params,
              location: loc(),
              ...(hasNext ? { get children() { return renderAt(idx + 1) } } : {}),
            })
          }
          return renderAt(0)
        })
        if (rootComp) {
          return createComponent(rootComp as unknown as (props: Record<string, unknown>) => unknown, {
            get params() {
              return matched().params
            },
            get location() {
              return loc()
            },
            get children() {
              return renderLeaf()
            },
          })
        }
        return renderLeaf
      },
    })
  }
}

export interface RouterProps extends RouterConfig {
  root?: (props: RouteSectionProps) => unknown
  children?: unknown
}

export function Router(props: RouterProps): unknown {
  const routes = props.routes ?? normalizeRoutes(props.children)
  const Comp = createRouter({ history: props.history, base: props.base, routes })
  return Comp({ root: props.root })
}

export function Route(props: RouteDefinition): RouteDefinition {
  return props
}

export function useLocation(): Location {
  const ctx = useContext(RouterContext)
  return ctx ? ctx.location() : readWindowLocation()
}

export function useParams<T extends Params = Params>(): T {
  const ctx = useContext(RouterContext)
  return (ctx ? ctx.params() : {}) as T
}

export function useNavigate(): NavigateFn {
  const ctx = useContext(RouterContext)
  if (!ctx) {
    return (to, options) => {
      if (typeof to === 'number') createBrowserHistory().go(to)
      else if (options?.replace) createBrowserHistory().replace(to, options?.state)
      else createBrowserHistory().push(to, options?.state)
    }
  }
  return ctx.navigate
}

export function useSearchParams<T extends Record<string, string> = Record<string, string>>(): [
  T,
  (params: Record<string, string | number | boolean | null | undefined>, options?: NavigateOptions) => void,
] {
  const ctx = useContext(RouterContext)
  const loc = ctx ? ctx.location : readWindowLocation
  const navigate = useNavigate()

  const searchObj = createMemo(() => {
    const sp = new URLSearchParams(loc().search)
    const obj: Record<string, string> = {}
    sp.forEach((v, k) => {
      obj[k] = v
    })
    return obj as T
  })

  const setSearchParams = (
    nextParams: Record<string, string | number | boolean | null | undefined>,
    options?: NavigateOptions,
  ): void => {
    const current = loc()
    const sp = new URLSearchParams(current.search)
    for (const [k, v] of Object.entries(nextParams)) {
      if (v === null || v === undefined || v === '') sp.delete(k)
      else sp.set(k, String(v))
    }
    const qs = sp.toString()
    navigate(`${current.pathname}${qs ? `?${qs}` : ''}${current.hash}`, options)
  }

  return [searchObj(), setSearchParams]
}

export interface AnchorProps {
  href: string
  replace?: boolean
  state?: unknown
  class?: unknown
  children?: unknown
  onClick?: (e: MouseEvent) => void
}

export function A(props: AnchorProps): Element {
  const navigate = useNavigate()
  const el = createElement('a')
  setAttribute(el, 'href', props.href)
  if (props.class !== undefined) setAttribute(el, 'class', props.class)
  setAttribute(el, 'onClick', (e: MouseEvent) => {
    props.onClick?.(e)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return
    }
    e.preventDefault()
    navigate(props.href, { replace: props.replace, state: props.state })
  })
  if (props.children !== undefined) {
    insert(el, () => props.children)
  }
  return el
}
