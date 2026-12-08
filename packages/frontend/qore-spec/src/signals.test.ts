import { describe, it, expect } from 'vitest'
import { createSignal, createMemo, createRoot, untrack, flush } from './runtime'

describe('Qore Spec · Signals & Memo 契约', () => {
  it('createSignal 支持基础读写与函数式更新', () => {
    const { count, setCount, dispose } = createRoot((dispose) => {
      const [count, setCount] = createSignal(1)
      expect(count()).toBe(1)
      return { count, setCount, dispose }
    })

    setCount(5)
    flush()
    expect(count()).toBe(5)

    setCount((prev) => prev + 10)
    flush()
    expect(count()).toBe(15)
    dispose()
  })

  it('createMemo 懒求值缓存与菱形依赖无抖动（Glitch-Free）', () => {
    let doubleRuns = 0
    let sumRuns = 0

    const { setBase, sum, dispose } = createRoot((dispose) => {
      const [base, setBase] = createSignal(2)
      const double = createMemo(() => {
        doubleRuns++
        return base() * 2
      })
      const triple = createMemo(() => base() * 3)
      const sum = createMemo(() => {
        sumRuns++
        return double() + triple()
      })

      expect(sum()).toBe(10)
      expect(doubleRuns).toBe(1)
      expect(sumRuns).toBe(1)

      // 重复读取不重新计算
      expect(sum()).toBe(10)
      expect(doubleRuns).toBe(1)
      expect(sumRuns).toBe(1)
      return { setBase, sum, dispose }
    })

    // 在 owned scope 外部变更上游后，菱形下游 sum 仅重算 1 次
    setBase(4)
    flush()
    expect(sum()).toBe(20)
    expect(doubleRuns).toBe(2)
    expect(sumRuns).toBe(2)

    dispose()
  })

  it('untrack 隔离依赖追踪', () => {
    let runs = 0

    const { setTracked, setIgnored, derived, dispose } = createRoot((dispose) => {
      const [tracked, setTracked] = createSignal(1)
      const [ignored, setIgnored] = createSignal(10)
      const derived = createMemo(() => {
        runs++
        return tracked() + untrack(() => ignored())
      })

      expect(derived()).toBe(11)
      expect(runs).toBe(1)
      return { setTracked, setIgnored, derived, dispose }
    })

    setIgnored(20)
    flush()
    expect(derived()).toBe(11)
    expect(runs).toBe(1)

    setTracked(2)
    flush()
    expect(derived()).toBe(22)
    expect(runs).toBe(2)

    dispose()
  })
})
