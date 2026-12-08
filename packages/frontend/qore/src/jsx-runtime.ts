import type { JSX as QoreJSX, JSXElement } from './types'

export type { QoreJSX as JSX }

export function Fragment(props: { children?: JSXElement }): JSXElement {
  return props.children ?? null
}

export function jsx(type: unknown, props: Record<string, unknown>): JSXElement {
  if (typeof type === 'function') {
    return (type as (p: Record<string, unknown>) => JSXElement)(props)
  }
  return null
}

export const jsxs = jsx
export const jsxDEV = jsx
