import { describe, it, expect } from 'vitest'
import {
  createSignal,
  createEffect,
  createRoot,
  getOwner,
  runWithOwner,
  onCleanup,
  createContext,
  useContext,
  flush,
} from './runtime'

describe('Qore Spec · Owner 与 Context 契约', () => {
  it('createRoot 销毁会级联停止内部所有子计算与清理函数', () => {
    let disposedCount = 0
    let effectRuns = 0

    const [sig, setSig] = createSignal(0)

    const outerDispose = createRoot((dispose) => {
      createRoot(() => {
        onCleanup(() => disposedCount++)
        createEffect(
          () => sig(),
          () => {
            effectRuns++
          },
        )
      })
      return dispose
    })

    flush()
    expect(effectRuns).toBe(1)

    setSig(1)
    flush()
    expect(effectRuns).toBe(2)

    outerDispose()
    expect(disposedCount).toBe(1)

    // 销毁后不再响应信号变更
    setSig(2)
    flush()
    expect(effectRuns).toBe(2)
  })

  it('getOwner 与 runWithOwner 能在脱离同步栈后恢复 Owner 上下文', () => {
    let cleaned = false
    let capturedOwner: ReturnType<typeof getOwner> = null

    const dispose = createRoot((d) => {
      capturedOwner = getOwner()
      return d
    })

    expect(capturedOwner).not.toBeNull()
    runWithOwner(capturedOwner, () => {
      onCleanup(() => {
        cleaned = true
      })
    })

    expect(cleaned).toBe(false)
    dispose()
    expect(cleaned).toBe(true)
  })

  it('createContext 与 useContext 沿 Owner 树向上查找且支持默认值', () => {
    const ThemeCtx = createContext('light')

    createRoot((dispose) => {
      expect(useContext(ThemeCtx)).toBe('light')

      ThemeCtx({
        value: 'brand',
        get children() {
          expect(useContext(ThemeCtx)).toBe('brand')
          return null
        },
      })

      dispose()
    })
  })
})
