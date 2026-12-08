import { describe, it, expect, beforeEach } from 'vitest'
import { compileQoreJsx } from '@xmcore/qore-vite'
import {
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  flush,
  onError,
} from '@xmcore/qore-signals'
import { Errored, Show, delegateEvents, insert, setAttribute } from '@xmcore/qore-dom'
import {
  Route,
  createRouter,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
  type HistoryAdapter,
  type Location,
} from '@xmcore/qore-router'
import { setupFakeDom, type FakeDocument, type FakeNode } from './fake-dom'

describe('Qore Spec · 五大核心自研边界能力契约', () => {
  let doc: FakeDocument

  beforeEach(() => {
    doc = setupFakeDom()
  })

  it('1. SVG 命名空间自动传递并在 foreignObject 内复位为 HTML', () => {
    const src = `
      export function Icon() {
        return (
          <svg viewBox="0 0 24 24">
            <path d="M0 0" />
            <foreignObject>
              <div>inside</div>
            </foreignObject>
          </svg>
        )
      }
    `
    const res = compileQoreJsx(src, { filename: 'Icon.tsx' })
    expect(res.code).toContain('_$createElement("svg", true)')
    expect(res.code).toContain('_$createElement("path", true)')
    expect(res.code).toContain('_$createElement("foreignObject", true)')
    expect(res.code).toContain('_$createElement("div")')
    expect(res.code).not.toContain('_$createElement("div", true)')
  })

  it('2. insert 列表节点复用与最小化移动（保留已挂载节点不被移出重插）', () => {
    const parent = doc.createElement('div')
    const a = doc.createElement('input')
    const b = doc.createElement('span')
    const c = doc.createElement('p')

    let removeCalls = 0
    let insertCalls = 0
    const origRemove = parent.removeChild.bind(parent)
    const origInsert = parent.insertBefore.bind(parent)
    parent.removeChild = (n) => {
      if (n === a) removeCalls++
      return origRemove(n)
    }
    parent.insertBefore = (n, r) => {
      if (n === a) insertCalls++
      return origInsert(n, r)
    }

    const [list, setList] = createSignal<FakeNode[]>([a, b])
    createRoot(() => {
      insert(parent as unknown as Node, list)
    })
    flush()
    expect(parent.childNodes).toEqual([a, b])
    expect(insertCalls).toBe(1)

    setList([a, c])
    flush()
    expect(parent.childNodes).toEqual([a, c])
    expect(removeCalls).toBe(0)
    expect(insertCalls).toBe(1)
  })

  it('3. Owner 错误冒泡与 Errored 边界捕获异步 Effect 错误及 reset 恢复', () => {
    const logs: string[] = []
    const [fail, setFail] = createSignal(false)
    let view!: () => unknown

    createRoot(() => {
      onError((e) => logs.push(`outer:${String(e)}`))

      view = Errored({
        fallback: (err, reset) => {
          logs.push(`caught:${(err as Error).message}`)
          return { err, reset }
        },
        get children() {
          createEffect(
            () => fail(),
            (shouldFail) => {
              if (shouldFail) throw new Error('boom-async')
            },
          )
          return 'ok'
        },
      }) as () => unknown
    })

    flush()
    expect(view()).toBe('ok')

    setFail(true)
    flush()
    flush()
    const res = view() as { err: Error; reset: () => void }
    expect(res.err.message).toBe('boom-async')
    expect(logs).toEqual(['caught:boom-async'])

    setFail(false)
    res.reset()
    flush()
    expect(view()).toBe('ok')
  })

  it('4. IME 中文输入合成保护与 delegateEvents 全局事件委托', () => {
    const input = doc.createElement('input')
    setAttribute(input as unknown as Element, 'value', 'init')
    expect(input.value).toBe('init')

    input.dispatchEvent({ type: 'compositionstart' })
    input.value = "zhong'wen"
    setAttribute(input as unknown as Element, 'value', 'init2')
    expect(input.value).toBe("zhong'wen")

    input.dispatchEvent({ type: 'compositionend' })
    setAttribute(input as unknown as Element, 'value', '中文')
    expect(input.value).toBe('中文')

    delegateEvents(['click'])
    const parent = doc.createElement('div')
    const child = doc.createElement('button')
    parent.appendChild(child)
    doc.appendChild(parent)

    const clicked: string[] = []
    setAttribute(parent as unknown as Element, 'onClick', () => clicked.push('parent'))
    setAttribute(child as unknown as Element, 'onClick', (e: Event) => {
      clicked.push('child')
      e.stopPropagation()
    })

    doc.dispatchEvent({ type: 'click', target: child })
    expect(clicked).toEqual(['child'])
  })

  it('5. @xmcore/qore-router 响应式路由匹配、参数解析与查询参数更新', () => {
    let currentLoc: Location = {
      pathname: '/users/42',
      search: '?tab=profile',
      hash: '',
      state: null,
      key: '1',
    }
    const listeners = new Set<(loc: Location) => void>()
    const mockHistory: HistoryAdapter = {
      location: () => currentLoc,
      push(to: string, state?: unknown) {
        const [pathPart, searchPart = ''] = to.split('?')
        currentLoc = {
          pathname: pathPart || '/',
          search: searchPart ? `?${searchPart}` : '',
          hash: '',
          state: state ?? null,
          key: String(Date.now()),
        }
        listeners.forEach((fn) => fn(currentLoc))
      },
      replace(to: string, state?: unknown) {
        mockHistory.push(to, state)
      },
      go() {},
      listen(fn) {
        listeners.add(fn)
        return () => listeners.delete(fn)
      },
    }

    let capturedParams: Record<string, string> = {}
    let capturedTab = ''
    let navFn: ((to: string) => void) | null = null
    let updateSearch: ((p: Record<string, string>) => void) | null = null
    let out!: () => unknown

    createRoot(() => {
      const RouterComp = createRouter({
        history: mockHistory,
        routes: [
          Route({
            path: '/users/:id',
            component: () => {
              const loc = createMemo(() => useLocation().pathname)
              const params = createMemo(() => useParams())
              const [sp, setSp] = useSearchParams()
              navFn = useNavigate()
              updateSearch = setSp
              capturedParams = params()
              capturedTab = sp.tab
              return `${loc()}:${params().id}:${sp.tab}`
            },
          }),
          Route({
            path: '*',
            component: () => '404',
          }),
        ],
      })
      out = RouterComp({}) as () => unknown
    })

    expect(out()).toBe('/users/42:42:profile')
    expect(capturedParams.id).toBe('42')
    expect(capturedTab).toBe('profile')

    updateSearch?.({ tab: 'billing' })
    flush()
    expect(currentLoc.search).toBe('?tab=billing')

    navFn?.('/unknown')
    flush()
    expect(out()).toBe('404')
  })

  it('6. insert 在 Fragment / 嵌套 Accessor 中可追踪 Show 切换并正确清理', () => {
    const parent = doc.createElement('div')
    const [open, setOpen] = createSignal(false)
    const childA = doc.createElement('span')
    const childB = doc.createElement('p')

    const showMemo = createMemo(() => (open() ? childB : null))
    createRoot(() => {
      insert(parent as unknown as Node, () => [childA, showMemo])
    })
    flush()
    const elements = () => parent.childNodes.filter((n) => n.nodeType === 1)
    expect(elements()).toEqual([childA])

    setOpen(true)
    flush()
    expect(elements()).toEqual([childA, childB])

    setOpen(false)
    flush()
    expect(elements()).toEqual([childA])
  })
})
