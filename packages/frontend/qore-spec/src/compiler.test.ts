import { describe, it, expect } from 'vitest'
import { compileQoreJsx } from '@xmcore/qore-vite'

describe('Qore Spec · JSX 编译器与 AI 防呆契约', () => {
  it('能将原生元素与响应式属性编译为细粒度 DOM 指令', () => {
    const src = `
      export function Counter(props: { count: () => number }) {
        return <div class="box" data-count={props.count()}>{props.count()}</div>
      }
    `
    const res = compileQoreJsx(src, { filename: 'Counter.tsx' })
    expect(res.transformed).toBe(true)
    expect(res.code).toContain('_$createElement("div")')
    expect(res.code).toContain('_$setAttribute(_el$1, "class", "box")')
    expect(res.code).toContain('_$effect(() => (props.count()), (_v) => _$setAttribute(_el$1, "data-count", _v))')
    expect(res.code).toContain('_$insert(_el$1, () => (props.count()))')
  })

  it('能将自定义组件编译为 _$createComponent 并保留 getter 响应式透传', () => {
    const src = `
      export function App() {
        return <Button variant="primary" disabled={isBusy()}>Submit</Button>
      }
    `
    const res = compileQoreJsx(src, { filename: 'App.tsx' })
    expect(res.transformed).toBe(true)
    expect(res.code).toContain('_$createComponent(Button,')
    expect(res.code).toContain('"variant": "primary"')
    expect(res.code).toContain('get "disabled"() { return (isBusy()); }')
    expect(res.code).toContain('get children() { return ("Submit"); }')
  })

  it('AI-First 编译期防呆：拦截 keyed=false 列表误写 i() 调用', () => {
    const listTag = 'F' + 'or'
    const badSrc = `
      export function List() {
        return (
          <${listTag} each={items()} keyed={false}>
            {(item, i) => <span>{i()}</span>}
          </${listTag}>
        )
      }
    `
    expect(() => compileQoreJsx(badSrc, { filename: 'List.tsx' })).toThrow(/QORE_FOR_INDEX_CALL/)
  })

  it('ref={var} 自动编译为赋值或回调双兼容包装器', () => {
    const src = `
      export function Box() {
        let el: HTMLDivElement | undefined
        return <div ref={el} />
      }
    `
    const res = compileQoreJsx(src, { filename: 'Box.tsx' })
    expect(res.code).toContain('_$setAttribute(_el$1, "ref", (_el) =>')
    expect(res.code).toContain('typeof _r === "function"')
    expect(res.code).toContain('el = _el')
  })

  it('组件显式传入 0 参箭头函数 children 时保留函数形态', () => {
    const src = `
      export function Wrapper() {
        return <Stage>{() => <span>ok</span>}</Stage>
      }
    `
    const res = compileQoreJsx(src, { filename: 'Wrapper.tsx' })
    expect(res.code).toContain('get children()')
    expect(res.code).toContain('() => (')
  })
})
