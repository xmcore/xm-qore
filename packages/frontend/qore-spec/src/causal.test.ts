import { describe, it, expect } from 'vitest'
import {
  createSignal,
  createMemo,
  createEffect,
  createRoot,
  flush,
  enableCausalTrace,
  getCausalGraph,
  clearCausalTrace,
  exportCausalReportJson,
} from '@xmcore/qore-signals'

describe('Qore Spec · AI 因果自省图契约', () => {
  it('开启因果追踪后精准记录 Signal -> Memo -> Effect 因果链路并导出结构化 JSON', () => {
    clearCausalTrace()
    enableCausalTrace(true)

    const { setPrice, dispose } = createRoot((dispose) => {
      const [price, setPrice] = createSignal(10, { name: 'price' })
      const doubled = createMemo(() => price() * 2, { name: 'doubledPrice' })
      createEffect(
        () => doubled(),
        () => {},
      )
      return { setPrice, dispose }
    })

    flush()
    clearCausalTrace()

    setPrice(25)
    flush()

    const graph = getCausalGraph()
    expect(graph.map((e) => `${e.kind}:${e.name}`)).toEqual([
      'signal:write:price',
      'memo:eval:doubledPrice',
      'effect:run:createEffect',
    ])

    const json = JSON.parse(exportCausalReportJson())
    expect(json.framework).toBe('qore')
    expect(json.totalEvents).toBe(3)

    enableCausalTrace(false)
    clearCausalTrace()
    dispose()
  })
})
