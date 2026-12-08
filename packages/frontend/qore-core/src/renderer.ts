import { createEffect, createRoot, flush, onCleanup } from '@xmcore/qore-signals'
import type { RendererAdapter, UniversalRenderer } from './types'

function flattenNodes<TNode>(
  adapter: RendererAdapter<TNode>,
  value: unknown,
  out: TNode[] = [],
): TNode[] {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return out
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      flattenNodes(adapter, value[i], out)
    }
    return out
  }
  if (typeof value === 'function') {
    return flattenNodes(adapter, (value as () => unknown)(), out)
  }
  if (typeof value === 'object') {
    out.push(value as TNode)
    return out
  }
  out.push(adapter.createTextNode(String(value)))
  return out
}

export function createRenderer<TNode>(
  adapter: RendererAdapter<TNode>,
): UniversalRenderer<TNode> {
  function removeList(parent: TNode, nodes: TNode[]): void {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      if (adapter.getParentNode(n) === parent) {
        adapter.removeNode(parent, n)
      }
    }
  }

  function insert(parent: TNode, accessor: unknown, marker: TNode | null = null): void {
    if (typeof accessor !== 'function') {
      const nodes = flattenNodes(adapter, accessor)
      for (let i = 0; i < nodes.length; i++) {
        adapter.insertNode(parent, nodes[i], marker)
      }
      return
    }

    let currentNodes: TNode[] = []

    createEffect(
      () => (accessor as () => unknown)(),
      (nextVal) => {
        if (
          (typeof nextVal === 'string' || typeof nextVal === 'number') &&
          currentNodes.length === 1 &&
          adapter.isTextNode(currentNodes[0])
        ) {
          adapter.setText(currentNodes[0], String(nextVal))
          return
        }
        const nextNodes = flattenNodes(adapter, nextVal)
        removeList(parent, currentNodes)
        for (let i = 0; i < nextNodes.length; i++) {
          adapter.insertNode(parent, nextNodes[i], marker)
        }
        currentNodes = nextNodes
      },
    )

    onCleanup(() => {
      removeList(parent, currentNodes)
      currentNodes = []
    })
  }

  function spread(node: TNode, props: Record<string, unknown>): void {
    const descriptors = Object.getOwnPropertyDescriptors(props)
    for (const key of Object.keys(descriptors)) {
      if (key === 'children') continue
      const desc = descriptors[key]
      if (desc.get) {
        let prev: unknown
        createEffect(
          () => desc.get!.call(props),
          (val) => {
            adapter.setProperty(node, key, val, prev)
            prev = val
          },
        )
      } else {
        adapter.setProperty(node, key, desc.value)
      }
    }
  }

  function render(code: () => unknown, container: TNode): () => void {
    const dispose = createRoot((d) => {
      insert(container, code)
      return d
    })
    flush()
    return () => {
      dispose()
      let cur = adapter.getFirstChild(container)
      while (cur) {
        const next = adapter.getNextSibling(cur)
        adapter.removeNode(container, cur)
        cur = next
      }
    }
  }

  return {
    createElement: (type) => adapter.createElement(type),
    createTextNode: (value) => adapter.createTextNode(value),
    setProperty: (node, key, value) => adapter.setProperty(node, key, value),
    insert,
    spread,
    render,
  }
}
