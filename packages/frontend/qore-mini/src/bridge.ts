import { createRenderer, type RendererAdapter } from '@xmcore/qore-core'

export interface MiniVNode {
  id: number
  kind: 'element' | 'text'
  type: string
  text: string
  props: Record<string, unknown>
  parent: MiniVNode | null
  children: MiniVNode[]
}

export type MiniPatch =
  | { op: 'create'; id: number; nodeType: string; kind: 'element' | 'text'; text?: string }
  | { op: 'setProp'; id: number; key: string; value: unknown }
  | { op: 'setText'; id: number; text: string }
  | { op: 'insert'; parentId: number; nodeId: number; anchorId: number | null }
  | { op: 'remove'; parentId: number; nodeId: number }

export function createMiniBridgeHost() {
  let nextId = 1
  const patches: MiniPatch[] = []

  const root: MiniVNode = {
    id: 0,
    kind: 'element',
    type: 'page',
    text: '',
    props: {},
    parent: null,
    children: [],
  }

  const adapter: RendererAdapter<MiniVNode> = {
    createElement(type) {
      const id = nextId++
      patches.push({ op: 'create', id, nodeType: type, kind: 'element' })
      return { id, kind: 'element', type, text: '', props: {}, parent: null, children: [] }
    },
    createTextNode(value) {
      const id = nextId++
      patches.push({ op: 'create', id, nodeType: '#text', kind: 'text', text: value })
      return { id, kind: 'text', type: '#text', text: value, props: {}, parent: null, children: [] }
    },
    setText(node, value) {
      if (node.text !== value) {
        node.text = value
        patches.push({ op: 'setText', id: node.id, text: value })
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
      patches.push({
        op: 'insert',
        parentId: parent.id,
        nodeId: node.id,
        anchorId: anchor ? anchor.id : null,
      })
    },
    removeNode(parent, node) {
      const idx = parent.children.indexOf(node)
      if (idx >= 0) parent.children.splice(idx, 1)
      node.parent = null
      patches.push({ op: 'remove', parentId: parent.id, nodeId: node.id })
    },
    setProperty(node, key, value) {
      if (!Object.is(node.props[key], value)) {
        node.props[key] = value
        patches.push({ op: 'setProp', id: node.id, key, value })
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

  function flushPatches(): MiniPatch[] {
    return patches.splice(0, patches.length)
  }

  return {
    root,
    renderer,
    flushPatches,
  }
}
