const templateCache = new Map<string, HTMLTemplateElement>()

/**
 * 静态 HTML 模板克隆工厂：首次解析为 <template>，后续 O(1) cloneNode(true)
 */
export function template(html: string, isSVG = false): () => Node {
  let tmpl = templateCache.get(html)
  if (!tmpl) {
    tmpl = document.createElement('template')
    tmpl.innerHTML = isSVG ? `<svg>${html}</svg>` : html
    templateCache.set(html, tmpl)
  }
  const node = isSVG
    ? (tmpl.content.firstChild as SVGElement).firstChild!
    : tmpl.content.firstChild!
  return () => node.cloneNode(true)
}

export function createElement(tag: string, isSVG = false): Element {
  return isSVG
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag)
}
