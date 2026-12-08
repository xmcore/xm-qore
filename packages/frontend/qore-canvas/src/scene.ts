import { createRenderer, type RendererAdapter } from '@xmcore/qore-core'

export interface CanvasNode {
  kind: 'element' | 'text'
  type: string
  text: string
  props: Record<string, unknown>
  parent: CanvasNode | null
  children: CanvasNode[]
}

export interface CanvasDrawContext {
  clearRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  arc(x: number, y: number, r: number, start: number, end: number): void
  stroke(): void
  fillRect(x: number, y: number, w: number, h: number): void
  fillText(text: string, x: number, y: number): void
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  font: string
}

export function createCanvasStage(
  ctx?: CanvasDrawContext,
  width = 454,
  height = 454,
) {
  let dirty = false
  let drawCount = 0

  const root: CanvasNode = {
    kind: 'element',
    type: 'stage',
    text: '',
    props: { width, height },
    parent: null,
    children: [],
  }

  function scheduleDraw(): void {
    if (dirty) return
    dirty = true
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => flushDraw())
    }
  }

  function drawNode(node: CanvasNode, drawCtx: CanvasDrawContext): void {
    if (node.kind === 'text') {
      const p = node.parent?.props ?? {}
      drawCtx.fillStyle = String(p.color ?? '#ffffff')
      drawCtx.font = String(p.font ?? '16px sans-serif')
      drawCtx.fillText(node.text, Number(p.x ?? 0), Number(p.y ?? 0))
      return
    }

    const p = node.props
    if (node.type === 'box') {
      drawCtx.fillStyle = String(p.fill ?? '#111827')
      drawCtx.fillRect(Number(p.x ?? 0), Number(p.y ?? 0), Number(p.w ?? 0), Number(p.h ?? 0))
    } else if (node.type === 'arc') {
      drawCtx.strokeStyle = String(p.stroke ?? '#4f46e5')
      drawCtx.lineWidth = Number(p.lineWidth ?? 8)
      drawCtx.beginPath()
      drawCtx.arc(
        Number(p.cx ?? width / 2),
        Number(p.cy ?? height / 2),
        Number(p.r ?? 120),
        Number(p.startAngle ?? 0),
        Number(p.endAngle ?? Math.PI * 2),
      )
      drawCtx.stroke()
    }

    for (let i = 0; i < node.children.length; i++) {
      drawNode(node.children[i], drawCtx)
    }
  }

  function flushDraw(): number {
    if (!dirty) return drawCount
    dirty = false
    drawCount++
    if (ctx) {
      ctx.clearRect(0, 0, width, height)
      drawNode(root, ctx)
    }
    return drawCount
  }

  const adapter: RendererAdapter<CanvasNode> = {
    createElement(type) {
      return { kind: 'element', type, text: '', props: {}, parent: null, children: [] }
    },
    createTextNode(value) {
      return { kind: 'text', type: '#text', text: value, props: {}, parent: null, children: [] }
    },
    setText(node, value) {
      if (node.text !== value) {
        node.text = value
        scheduleDraw()
      }
    },
    insertNode(parent, node, anchor) {
      node.parent = parent
      if (!anchor) {
        parent.children.push(node)
      } else {
        const idx = parent.children.indexOf(anchor)
        if (idx >= 0) parent.children.splice(idx, 0, node)
        else parent.children.push(node)
      }
      scheduleDraw()
    },
    removeNode(parent, node) {
      const idx = parent.children.indexOf(node)
      if (idx >= 0) parent.children.splice(idx, 1)
      node.parent = null
      scheduleDraw()
    },
    setProperty(node, key, value) {
      if (!Object.is(node.props[key], value)) {
        node.props[key] = value
        scheduleDraw()
      }
    },
    isTextNode(node) {
      return node.kind === 'text'
    },
    getParentNode(node) {
      return node.parent
    },
    getFirstChild(node) {
      return node.children[0] ?? null
    },
    getNextSibling(node) {
      if (!node.parent) return null
      const idx = node.parent.children.indexOf(node)
      return idx >= 0 && idx + 1 < node.parent.children.length
        ? node.parent.children[idx + 1]
        : null
    },
  }

  const renderer = createRenderer(adapter)

  return {
    root,
    renderer,
    flushDraw,
    getDrawCount: () => drawCount,
    isDirty: () => dirty,
  }
}
