export interface RendererAdapter<TNode> {
  createElement(type: string): TNode
  createTextNode(value: string): TNode
  setText(node: TNode, value: string): void
  insertNode(parent: TNode, node: TNode, anchor: TNode | null): void
  removeNode(parent: TNode, node: TNode): void
  setProperty(node: TNode, key: string, value: unknown, prevValue?: unknown): void
  isTextNode(node: TNode): boolean
  getParentNode(node: TNode): TNode | null
  getFirstChild(node: TNode): TNode | null
  getNextSibling(node: TNode): TNode | null
}

export interface UniversalRenderer<TNode> {
  createElement: (type: string) => TNode
  createTextNode: (value: string) => TNode
  setProperty: (node: TNode, key: string, value: unknown) => void
  insert: (parent: TNode, accessor: unknown, marker?: TNode | null) => void
  spread: (node: TNode, props: Record<string, unknown>) => void
  render: (code: () => unknown, container: TNode) => () => void
}
