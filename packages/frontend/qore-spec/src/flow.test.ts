import { describe, it, expect } from 'vitest'
import {
  createSignal,
  createRoot,
  mapArray,
  createUniqueId,
  omit,
  flush,
} from './runtime'
import {
  createSignal as qSignal,
  createMemo as qMemo,
  createEffect as qEffect,
  createSelector as qSelector,
  createRoot as qRoot,
  flush as qFlush,
  createReaction,
  until,
} from '@xmcore/qore'
import { For } from '@xmcore/qore-dom'

describe('Qore Spec · 集合映射与辅助原语契约', () => {
  it('mapArray keyed=false 非键控模式按索引复用且 item 为 Accessor、index 为纯数字', () => {
    let mapRuns = 0

    const { setList, mapped, dispose } = createRoot((dispose) => {
      const [list, setList] = createSignal(['a', 'b'])

      const mapped = mapArray(
        list,
        (item, index) => {
          mapRuns++
          expect(typeof item).toBe('function')
          expect(typeof index).toBe('number')
          return () => `${index}:${item()}`
        },
        { keyed: false },
      )

      expect(mapped().map((fn) => fn())).toEqual(['0:a', '1:b'])
      expect(mapRuns).toBe(2)

      return { setList, mapped, dispose }
    })

    // 原地更新第 1 项的值，不重建映射节点
    setList(['a', 'b2'])
    flush()
    expect(mapped().map((fn) => fn())).toEqual(['0:a', '1:b2'])
    expect(mapRuns).toBe(2)

    // 新增第 2 项，仅新增 1 次映射
    setList(['a', 'b2', 'c'])
    flush()
    expect(mapped().map((fn) => fn())).toEqual(['0:a', '1:b2', '2:c'])
    expect(mapRuns).toBe(3)

    dispose()
  })

  it('createUniqueId 生成唯一前缀 ID 且 omit 保留响应式 Getter', () => {
    const { setVal, rest, dispose } = createRoot((dispose) => {
      const id1 = createUniqueId()
      const id2 = createUniqueId()
      expect(id1).not.toBe(id2)

      const [val, setVal] = createSignal('hello')
      const source = {
        get title() {
          return val()
        },
        secret: 'drop-me',
      }
      const rest = omit(source, 'secret')
      expect('secret' in rest).toBe(false)
      expect(rest.title).toBe('hello')
      return { setVal, rest, dispose }
    })

    setVal('world')
    flush()
    expect(rest.title).toBe('world')

    dispose()
  })

  it('createSelector 仅在选中态翻转的对应 key 上触发局部更新', () => {
    const [active, setActive] = qSignal<string>('a')
    const runs = { a: 0, b: 0, c: 0 }

    const dispose = qRoot((d) => {
      const isSelected = qSelector(active)
      qEffect(() => isSelected('a'), () => { runs.a++ })
      qEffect(() => isSelected('b'), () => { runs.b++ })
      qEffect(() => isSelected('c'), () => { runs.c++ })
      return d
    })
    qFlush()
    expect(runs).toEqual({ a: 1, b: 1, c: 1 })

    setActive('b')
    qFlush()
    expect(runs).toEqual({ a: 2, b: 2, c: 1 })

    dispose()
  })

  it('For keyed=false 双模态访问兼容 item() 与 item.foo，且 createMemo 支持初始值', () => {
    const [list] = qSignal([{ name: 'alpha' }])
    let out!: () => unknown[]
    let sum!: () => number

    const dispose = qRoot((d) => {
      sum = qMemo((prev = 0) => prev + 10, 0)
      out = For({
        each: list(),
        keyed: false,
        children: (item) => `${item().name}:${(item as unknown as { name: string }).name}`,
      }) as () => unknown[]
      return d
    })

    expect(sum()).toBe(10)
    expect(out()).toEqual(['alpha:alpha'])
    dispose()
  })

  it('createReaction 与 until 具备真实响应式语义', async () => {
    const [count, setCount] = qSignal(0)
    let invalidated = 0

    const dispose = qRoot((d) => {
      const track = createReaction(() => {
        invalidated++
      })
      track(() => count())
      return d
    })
    qFlush()
    expect(invalidated).toBe(0)

    const waitReady = until(() => count() >= 2)
    setCount(1)
    qFlush()
    expect(invalidated).toBe(1)

    setCount(2)
    qFlush()
    await expect(waitReady).resolves.toBe(true)
    dispose()
  })
})
