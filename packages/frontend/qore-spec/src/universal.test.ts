import { describe, it, expect } from 'vitest'
import { createSignal, flush } from '@xmcore/qore-signals'
import { KeepAlive, createComponent } from '@xmcore/qore-core'

describe('Qore Spec · Universal Renderer 与 KeepAlive 契约', () => {
  it('KeepAlive 切后台暂停挂载但不销毁内部状态，切回瞬间恢复原状态', () => {
    const [active, setActive] = createSignal(true)
    let mountCount = 0

    function StatefulTab() {
      mountCount++
      const [tabCounter, setTabCounter] = createSignal(10, { ownedWrite: true })
      setTabCounter(42)
      return () => tabCounter()
    }

    const view = createComponent(KeepAlive, {
      get active() {
        return active()
      },
      children: () => createComponent(StatefulTab, {}),
    }) as () => unknown

    const firstMount = view() as () => number
    expect(typeof firstMount).toBe('function')
    flush()
    expect(firstMount()).toBe(42)
    expect(mountCount).toBe(1)

    // 切到后台
    setActive(false)
    flush()
    expect(view()).toBeNull()

    // 切回前台：不重新挂载 StatefulTab，状态依然保留 42
    setActive(true)
    flush()
    const restored = view() as () => number
    expect(restored()).toBe(42)
    expect(mountCount).toBe(1)
  })
})
