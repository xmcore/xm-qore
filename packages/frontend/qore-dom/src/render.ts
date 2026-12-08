import { createRoot, flush } from '@xmcore/qore-signals'
import { insert } from './insert'

export function render(code: () => unknown, element: Element): () => void {
  const dispose = createRoot((d) => {
    insert(element, code)
    return d
  })
  flush()
  return () => {
    dispose()
    element.textContent = ''
  }
}
