import { describe, it, expect, beforeEach } from 'vitest'
import { createEffect, createRoot, createSignal, flush } from '@xmcore/qore-signals'
import { Portal, Show, insert, setAttribute, spread } from '@xmcore/qore-dom'
import { setupFakeDom, type FakeDocument } from './fake-dom'

describe('Qore Spec · Portal 与 Show 复合边界契约', () => {
  let doc: FakeDocument

  beforeEach(() => {
    doc = setupFakeDom()
  })

  it('7. Show + Portal 开关切换时正确挂载与销毁宿主节点，且 spread 兼容 null/undefined', () => {
    const parent = doc.createElement('div')
    const mountTarget = doc.createElement('div')
    expect(() => spread(parent as unknown as Element, undefined)).not.toThrow()

    const [open, setOpen] = createSignal(false)
    createRoot(() => {
      insert(
        parent as unknown as Node,
        Show({
          get when() {
            return open()
          },
          get children() {
            return Portal({
              mount: mountTarget as unknown as Element,
              get children() {
                return doc.createElement('div')
              },
            })
          },
        }),
      )
    })
    flush()
    expect(mountTarget.childNodes.length).toBe(0)

    setOpen(true)
    flush()
    expect(mountTarget.childNodes.length).toBe(1)

    setOpen(false)
    flush()
    expect(mountTarget.childNodes.length).toBe(0)
  })

  it('8. Show + Portal 经由微任务异步调度（非手动 flush）关闭时能正确卸载宿主节点', async () => {
    const parent = doc.createElement('div')
    const mountTarget = doc.createElement('div')
    const [open, setOpen] = createSignal(false)

    createRoot(() => {
      insert(
        parent as unknown as Node,
        () => [
          doc.createElement('span'),
          Show({
            get when() {
              return open()
            },
            get children() {
              return Portal({
                mount: mountTarget as unknown as Element,
                get children() {
                  return doc.createElement('div')
                },
              })
            },
          }),
        ],
      )
    })

    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(0)

    setOpen(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(1)

    setOpen(false)
    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(0)
  })

  it('9. 模拟 Dialog/Select 复合场景：Show + Portal + 嵌套 createEffect/onCleanup 反复开关零泄漏', async () => {
    const parent = doc.createElement('div')
    const mountTarget = doc.createElement('div')
    const [open, setOpen] = createSignal(false)
    let effectRuns = 0
    let cleanupRuns = 0

    createRoot(() => {
      createEffect(
        () => open(),
        (isOpen) => {
          effectRuns++
          if (isOpen) {
            return () => {
              cleanupRuns++
            }
          }
        },
      )

      insert(
        parent as unknown as Node,
        Show({
          get when() {
            return open()
          },
          get children() {
            return Portal({
              mount: mountTarget as unknown as Element,
              get children() {
                const box = doc.createElement('div')
                setAttribute(box as unknown as Element, 'role', 'dialog')
                return box
              },
            })
          },
        }),
      )
    })

    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(0)

    setOpen(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(1)

    setOpen(false)
    await Promise.resolve()
    await Promise.resolve()
    expect(mountTarget.childNodes.length).toBe(0)
    expect(cleanupRuns).toBe(1)
    expect(effectRuns).toBeGreaterThanOrEqual(2)
  })
})
