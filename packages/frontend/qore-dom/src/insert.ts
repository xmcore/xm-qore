import { createEffect, createRoot, getOwner, onCleanup, runWithOwner } from '@xmcore/qore-signals'

export type Mountable = unknown

function normalizeArray(value: unknown, out: Node[] = []): Node[] {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return out
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      normalizeArray(value[i], out)
    }
    return out
  }
  if (typeof value === 'function') {
    return normalizeArray((value as () => unknown)(), out)
  }
  if (value instanceof Node) {
    if (value.nodeType === 11) {
      let child = value.firstChild
      while (child) {
        const next = child.nextSibling
        out.push(child)
        child = next
      }
    } else {
      out.push(value)
    }
    return out
  }
  out.push(document.createTextNode(String(value)))
  return out
}

function cleanRange(parent: Node, prevNodes: Node[]): void {
  for (let i = 0; i < prevNodes.length; i++) {
    const n = prevNodes[i]
    if (n.parentNode === parent) {
      parent.removeChild(n)
    }
  }
}

function reconcileNodes(parent: Node, prevNodes: Node[], nextNodes: Node[], marker: Node | null): void {
  if (prevNodes.length === 0) {
    for (let i = 0; i < nextNodes.length; i++) {
      parent.insertBefore(nextNodes[i], marker)
    }
    return
  }
  if (nextNodes.length === 0) {
    cleanRange(parent, prevNodes)
    return
  }

  const nextSet = new Set(nextNodes)
  for (let i = 0; i < prevNodes.length; i++) {
    const prev = prevNodes[i]
    if (!nextSet.has(prev) && prev.parentNode === parent) {
      parent.removeChild(prev)
    }
  }

  // 从后往前对齐，未移动的节点（如聚焦中的 input）不会被重新插入
  let after: Node | null = marker
  for (let i = nextNodes.length - 1; i >= 0; i--) {
    const next = nextNodes[i]
    if (next.parentNode !== parent || next.nextSibling !== after) {
      parent.insertBefore(next, after)
    }
    after = next
  }
}

function hasReactiveChild(value: unknown): boolean {
  if (typeof value === 'function') return true
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasReactiveChild(value[i])) return true
    }
  }
  return false
}

function unwrapReactive(value: unknown): unknown {
  let cur = value
  while (typeof cur === 'function') {
    cur = (cur as () => unknown)()
  }
  return cur
}

export function insert(
  parent: Node,
  accessor: Mountable,
  marker: Node | null = null,
): void {
  if (!hasReactiveChild(accessor)) {
    const nodes = normalizeArray(accessor)
    for (let i = 0; i < nodes.length; i++) {
      parent.insertBefore(nodes[i], marker)
    }
    return
  }

  // 数组形态（如 Fragment / 多子节点列表）：为每个响应式槽位分配独立 insert，避免局部更新重跑兄弟组件
  if (Array.isArray(accessor)) {
    for (let i = 0; i < accessor.length; i++) {
      const item = accessor[i]
      if (!hasReactiveChild(item)) {
        const nodes = normalizeArray(item)
        for (let j = 0; j < nodes.length; j++) {
          parent.insertBefore(nodes[j], marker)
        }
      } else {
        const slotMarker = document.createTextNode('')
        parent.insertBefore(slotMarker, marker)
        insert(parent, item, slotMarker)
      }
    }
    return
  }

  const hostOwner = getOwner()
  let currentNodes: Node[] = []
  let childDisposers: Array<() => void> = []

  const disposeChildSlots = () => {
    for (let i = 0; i < childDisposers.length; i++) {
      try {
        childDisposers[i]()
      } catch (err) {
        console.error('[Qore Insert Slot Dispose Error]', err)
      }
    }
    childDisposers = []
  }

  createEffect(
    () => {
      const val = unwrapReactive((accessor as () => unknown)())
      if (typeof val === 'string' || typeof val === 'number') {
        return val
      }
      if (Array.isArray(val) && hasReactiveChild(val)) {
        return val
      }
      return normalizeArray(val)
    },
    (nextVal) => {
      disposeChildSlots()

      // 优化纯文本单节点原地更新
      if (
        (typeof nextVal === 'string' || typeof nextVal === 'number') &&
        currentNodes.length === 1 &&
        currentNodes[0].nodeType === 3
      ) {
        currentNodes[0].nodeValue = String(nextVal)
        return
      }

      if (Array.isArray(nextVal) && hasReactiveChild(nextVal)) {
        cleanRange(parent, currentNodes)
        currentNodes = []
        const slotNodes: Node[] = []
        runWithOwner(hostOwner, () => {
          for (let i = 0; i < nextVal.length; i++) {
            const item = nextVal[i]
            if (!hasReactiveChild(item)) {
              const nodes = normalizeArray(item)
              for (let j = 0; j < nodes.length; j++) {
                parent.insertBefore(nodes[j], marker)
                slotNodes.push(nodes[j])
              }
            } else {
              const slotMarker = document.createTextNode('')
              parent.insertBefore(slotMarker, marker)
              slotNodes.push(slotMarker)
              const dispose = createRoot((d) => {
                insert(parent, item, slotMarker)
                return d
              })
              childDisposers.push(dispose)
            }
          }
        })
        currentNodes = slotNodes
        return
      }

      const nextNodes = Array.isArray(nextVal) ? nextVal : normalizeArray(nextVal)
      reconcileNodes(parent, currentNodes, nextNodes, marker)
      currentNodes = nextNodes
    },
  )

  onCleanup(() => {
    disposeChildSlots()
    cleanRange(parent, currentNodes)
    currentNodes = []
  })
}
