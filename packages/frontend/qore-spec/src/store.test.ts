import { describe, it, expect } from 'vitest'
import { createRoot, createEffect, flush, createStore, reconcile } from './runtime'

describe('Qore Spec · Store 与 Reconcile 契约', () => {
  it('createStore 细粒度键级追踪（修改无关字段不触发其他依赖重算）', () => {
    let nameRuns = 0
    let countRuns = 0

    const { setState, dispose } = createRoot((dispose) => {
      const [state, setState] = createStore({
        user: { name: 'Alice', age: 20 },
        count: 0,
      })

      createEffect(
        () => state.user.name,
        () => {
          nameRuns++
        },
      )
      createEffect(
        () => state.count,
        () => {
          countRuns++
        },
      )

      return { setState, dispose }
    })

    flush()
    expect(nameRuns).toBe(1)
    expect(countRuns).toBe(1)

    setState((draft) => {
      draft.count = 1
    })
    flush()
    expect(countRuns).toBe(2)
    expect(nameRuns).toBe(1)

    setState((draft) => {
      draft.user.name = 'Bob'
    })
    flush()
    expect(nameRuns).toBe(2)
    expect(countRuns).toBe(2)

    dispose()
  })

  it('reconcile 按主键精准差异更新数组并保留未变项引用', () => {
    let firstItemRuns = 0

    const { state, setState, dispose } = createRoot((dispose) => {
      const [state, setState] = createStore({
        items: [
          { id: 1, label: 'A' },
          { id: 2, label: 'B' },
        ],
      })

      createEffect(
        () => state.items[0].label,
        () => {
          firstItemRuns++
        },
      )

      return { state, setState, dispose }
    })

    flush()
    expect(firstItemRuns).toBe(1)

    setState((draft) => {
      reconcile(
        [
          { id: 1, label: 'A' },
          { id: 2, label: 'B2' },
          { id: 3, label: 'C' },
        ],
        (item) => item.id,
      )(draft.items)
    })
    flush()

    expect(state.items.length).toBe(3)
    expect(state.items[1].label).toBe('B2')
    expect(firstItemRuns).toBe(1)

    dispose()
  })
})
