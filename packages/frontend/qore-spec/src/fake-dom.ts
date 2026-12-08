export class FakeNode {
  nodeType = 1
  parentNode: FakeNode | null = null
  childNodes: FakeNode[] = []
  nodeValue: string | null = null
  listeners = new Map<string, Array<(ev: unknown) => void>>()
  attrs = new Map<string, string>()

  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null
  }

  get nextSibling(): FakeNode | null {
    if (!this.parentNode) return null
    const idx = this.parentNode.childNodes.indexOf(this)
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null
  }

  insertBefore(node: FakeNode, ref: FakeNode | null): FakeNode {
    if (node.parentNode) node.parentNode.removeChild(node)
    node.parentNode = this
    if (!ref) {
      this.childNodes.push(node)
    } else {
      const idx = this.childNodes.indexOf(ref)
      if (idx >= 0) this.childNodes.splice(idx, 0, node)
      else this.childNodes.push(node)
    }
    return node
  }

  removeChild(node: FakeNode): FakeNode {
    const idx = this.childNodes.indexOf(node)
    if (idx >= 0) {
      this.childNodes.splice(idx, 1)
      node.parentNode = null
    }
    return node
  }

  appendChild(node: FakeNode): FakeNode {
    return this.insertBefore(node, null)
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    const arr = this.listeners.get(type) ?? []
    arr.push(fn)
    this.listeners.set(type, arr)
  }

  dispatchEvent(ev: { type: string; target?: unknown; stopPropagation?: () => void }): void {
    ev.target = ev.target ?? this
    ev.stopPropagation = ev.stopPropagation ?? (() => {})
    const arr = this.listeners.get(ev.type) ?? []
    for (const fn of arr) fn(ev)
  }

  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v)
  }

  removeAttribute(k: string): void {
    this.attrs.delete(k)
  }
}

export class FakeElement extends FakeNode {
  tagName: string
  className = ''
  value = ''
  constructor(tag: string) {
    super()
    this.tagName = tag.toUpperCase()
  }
}

export class FakeText extends FakeNode {
  constructor(text: string) {
    super()
    this.nodeType = 3
    this.nodeValue = text
  }
}

export class FakeDocument extends FakeNode {
  createElement(tag: string): FakeElement {
    return new FakeElement(tag)
  }
  createElementNS(_ns: string, tag: string): FakeElement {
    return new FakeElement(tag)
  }
  createTextNode(text: string): FakeText {
    return new FakeText(text)
  }
}

export function setupFakeDom(): FakeDocument {
  const doc = new FakeDocument()
  ;(globalThis as unknown as Record<string, unknown>).Node = FakeNode
  ;(globalThis as unknown as Record<string, unknown>).Element = FakeElement
  ;(globalThis as unknown as Record<string, unknown>).SVGElement = class FakeSVG extends FakeElement {}
  ;(globalThis as unknown as Record<string, unknown>).document = doc
  return doc
}
