import { describe, it, expect } from 'vitest'
import {
  createSignal,
  createEffect,
  createTrackedEffect,
  createRoot,
  onCleanup,
  flush,
} from './runtime'

describe('Qore Spec · Effects 与清理时序契约', () => {
  it('两段式 createEffect(compute, apply) 严格读写分离与返回清理函数', () => {
    const log: string[] = []
    const { setVal, dispose } = createRoot((dispose) => {
      const [val, setVal] = createSignal('a')

      createEffect(
        () => val(),
        (next, prev) => {
          log.push(`apply:${String(prev)}->${next}`)
          return () => log.push(`cleanup:${next}`)
        },
      )

      return { setVal, dispose }
    })

    flush()
    expect(log).toEqual(['apply:undefined->a'])

    setVal('b')
    flush()
    expect(log).toEqual(['apply:undefined->a', 'cleanup:a', 'apply:a->b'])

    dispose()
    expect(log).toEqual([
      'apply:undefined->a',
      'cleanup:a',
      'apply:a->b',
      'cleanup:b',
    ])
  })

  it('createTrackedEffect 追踪读取并在重跑和销毁时清理', () => {
    const events: string[] = []
    const { setNum, dispose } = createRoot((dispose) => {
      const [num, setNum] = createSignal(1)

      createTrackedEffect(() => {
        const cur = num()
        events.push(`run:${cur}`)
        return () => events.push(`clean:${cur}`)
      })

      return { setNum, dispose }
    })

    flush()
    expect(events).toEqual(['run:1'])

    setNum(2)
    flush()
    expect(events).toEqual(['run:1', 'clean:1', 'run:2'])

    dispose()
    expect(events).toEqual(['run:1', 'clean:1', 'run:2', 'clean:2'])
  })

  it('onCleanup 在 Root 销毁时按注册执行清理', () => {
    let cleaned = 0
    const dispose = createRoot((dispose) => {
      onCleanup(() => {
        cleaned++
      })
      expect(cleaned).toBe(0)
      return dispose
    })
    dispose()
    expect(cleaned).toBe(1)
  })
})
