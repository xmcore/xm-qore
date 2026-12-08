export * from '@xmcore/qore-signals'
export {
  createComponent,
  children,
  Show,
  For,
  Switch,
  Match,
  Dynamic,
  Portal,
  lazy,
  Loading,
  Errored,
  render,
  template,
  createElement,
  insert,
  setAttribute,
  spread,
  className,
  style,
  delegateEvents,
  type MatchProps,
  type Mountable,
} from '@xmcore/qore-dom'

export { KeepAlive } from '@xmcore/qore-core'

export * from './compat'
export * from './compat-extra'

export type {
  JSXElement,
  Component,
  ParentProps,
  ParentComponent,
  JSX,
} from './types'
