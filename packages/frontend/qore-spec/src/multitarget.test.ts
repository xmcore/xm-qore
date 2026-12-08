import { describe, it, expect } from 'vitest'
import { createSignal, flush } from '@xmcore/qore-signals'
import { createCanvasStage, type CanvasDrawContext } from '@xmcore/qore-canvas'
import { createMiniBridgeHost } from '@xmcore/qore-mini'

describe('Qore Spec · 多端后端适配契约（Canvas / Mini）', () => {
  it('qore-canvas 支持手表/车机弧形仪表信号驱动与合帧重绘', () => {
    const ops: string[] = []
    const mockCtx: CanvasDrawContext = {
      clearRect: () => ops.push('clear'),
      beginPath: () => ops.push('begin'),
      arc: (_x, _y, _r, _s, end) => ops.push(`arc:${end.toFixed(2)}`),
      stroke: () => ops.push('stroke'),
      fillRect: () => ops.push('rect'),
      fillText: (text) => ops.push(`text:${text}`),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
    }

    const stage = createCanvasStage(mockCtx, 454, 454)
    const [speed, setSpeed] = createSignal(60)

    const dispose = stage.renderer.render(() => {
      const arcEl = stage.renderer.createElement('arc')
      stage.renderer.spread(arcEl, {
        get endAngle() {
          return (speed() / 120) * Math.PI
        },
      })
      const labelEl = stage.renderer.createElement('box')
      stage.renderer.insert(labelEl, () => `${speed()} km/h`)
      return [arcEl, labelEl]
    }, stage.root)

    expect(stage.isDirty()).toBe(true)
    stage.flushDraw()
    expect(stage.getDrawCount()).toBe(1)
    expect(ops).toContain('arc:1.57')
    expect(ops).toContain('text:60 km/h')

    ops.length = 0
    setSpeed(120)
    flush()
    stage.flushDraw()
    expect(stage.getDrawCount()).toBe(2)
    expect(ops).toContain('arc:3.14')
    expect(ops).toContain('text:120 km/h')

    dispose()
  })

  it('qore-mini 在无 DOM 环境下将信号变更转化为精准增量 Patch 指令流', () => {
    const host = createMiniBridgeHost()
    const [title, setTitle] = createSignal('Init')

    const dispose = host.renderer.render(() => {
      const view = host.renderer.createElement('view')
      host.renderer.insert(view, () => title())
      return view
    }, host.root)

    const initPatches = host.flushPatches()
    expect(initPatches.some((p) => p.op === 'create' && p.nodeType === 'view')).toBe(true)
    expect(initPatches.some((p) => p.op === 'create' && p.kind === 'text' && p.text === 'Init')).toBe(true)

    setTitle('Updated')
    flush()
    const deltaPatches = host.flushPatches()
    expect(deltaPatches).toEqual([
      { op: 'setText', id: 2, text: 'Updated' },
    ])

    dispose()
  })
})
