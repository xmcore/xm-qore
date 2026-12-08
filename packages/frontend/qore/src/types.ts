import type { Accessor } from '@xmcore/qore-signals'

export type JSXElement =
  | Node
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly unknown[]
  | Accessor<unknown>

export type Component<P = Record<string, never>> = (props: P) => JSXElement
export type ParentProps<P = Record<string, never>> = P & { children?: JSXElement }
export type ParentComponent<P = Record<string, never>> = Component<ParentProps<P>>

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace JSX {
  export type Element = JSXElement

  export interface ElementClass {
    render(): Element
  }

  export interface ElementChildrenAttribute {
    children: Record<string, unknown>
  }

  export type CSSProperties = Record<string, string | number | undefined>

  export type EventHandler<T, E extends Event> = (
    e: E & { currentTarget: T; target: Element },
  ) => void

  export type EventHandlerUnion<T, E extends Event> =
    | EventHandler<T, E>
    | ((e: E & { currentTarget: T; target: Element }) => void)

  export interface DOMAttributes<T> {
    children?: JSXElement
    ref?: T | ((el: T) => void)
    class?: string | Record<string, boolean | undefined> | Array<string | Record<string, boolean | undefined> | undefined>
    className?: string
    classList?: Record<string, boolean | undefined>
    style?: string | CSSProperties
    id?: string
    title?: string
    role?: string
    tabIndex?: number
    hidden?: boolean
    draggable?: boolean
    contentEditable?: boolean | 'true' | 'false'
    spellCheck?: boolean
    onClick?: EventHandlerUnion<T, MouseEvent>
    onDblClick?: EventHandlerUnion<T, MouseEvent>
    onMouseDown?: EventHandlerUnion<T, MouseEvent>
    onMouseUp?: EventHandlerUnion<T, MouseEvent>
    onMouseEnter?: EventHandlerUnion<T, MouseEvent>
    onMouseLeave?: EventHandlerUnion<T, MouseEvent>
    onMouseMove?: EventHandlerUnion<T, MouseEvent>
    onPointerDown?: EventHandlerUnion<T, PointerEvent>
    onPointerUp?: EventHandlerUnion<T, PointerEvent>
    onPointerMove?: EventHandlerUnion<T, PointerEvent>
    onPointerCancel?: EventHandlerUnion<T, PointerEvent>
    onTouchStart?: EventHandlerUnion<T, TouchEvent>
    onTouchMove?: EventHandlerUnion<T, TouchEvent>
    onTouchEnd?: EventHandlerUnion<T, TouchEvent>
    onKeyDown?: EventHandlerUnion<T, KeyboardEvent>
    onKeyUp?: EventHandlerUnion<T, KeyboardEvent>
    onKeyPress?: EventHandlerUnion<T, KeyboardEvent>
    onInput?: EventHandlerUnion<T, InputEvent>
    onChange?: EventHandlerUnion<T, Event>
    onSubmit?: EventHandlerUnion<T, SubmitEvent>
    onFocus?: EventHandlerUnion<T, FocusEvent>
    onBlur?: EventHandlerUnion<T, FocusEvent>
    onScroll?: EventHandlerUnion<T, Event>
    onWheel?: EventHandlerUnion<T, WheelEvent>
    onContextMenu?: EventHandlerUnion<T, MouseEvent>
    onDragStart?: EventHandlerUnion<T, DragEvent>
    onDragOver?: EventHandlerUnion<T, DragEvent>
    onDrop?: EventHandlerUnion<T, DragEvent>
    [prop: string]: unknown
  }

  export interface HTMLAttributes<T = HTMLElement> extends DOMAttributes<T> {
    disabled?: boolean
    type?: string
    value?: string | number | readonly string[]
    checked?: boolean
    placeholder?: string
    name?: string
    href?: string
    target?: string
    rel?: string
    src?: string
    alt?: string
    width?: string | number
    height?: string | number
    min?: string | number
    max?: string | number
    step?: string | number
    rows?: number
    cols?: number
    readOnly?: boolean
    required?: boolean
    multiple?: boolean
    autoFocus?: boolean
    autoComplete?: string
    accept?: string
    for?: string
    htmlFor?: string
  }

  export interface IntrinsicElements {
    [elemName: string]: HTMLAttributes<HTMLElement>
  }
}
