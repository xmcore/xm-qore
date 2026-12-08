import { createEffect, runWithOwner } from '@xmcore/qore-signals'

const delegatedEvents = new Set<string>()
const EVENT_PREFIX = /^on([A-Za-z]+)$/

function resolveClassValue(val: unknown): string {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) {
    return val.map(resolveClassValue).filter(Boolean).join(' ')
  }
  if (typeof val === 'object') {
    const parts: string[] = []
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v) parts.push(k)
    }
    return parts.join(' ')
  }
  return String(val)
}

export function className(el: Element, value: unknown): void {
  const str = resolveClassValue(value)
  if (el instanceof SVGElement) {
    if (str) el.setAttribute('class', str)
    else el.removeAttribute('class')
  } else {
    ;(el as HTMLElement).className = str
  }
}

export function style(el: HTMLElement, value: unknown): void {
  if (!value) {
    el.removeAttribute('style')
    return
  }
  if (typeof value === 'string') {
    el.style.cssText = value
    return
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === null || v === undefined) {
        el.style.removeProperty(k)
      } else if (k.startsWith('--')) {
        el.style.setProperty(k, String(v))
      } else {
        ;(el.style as unknown as Record<string, string>)[k] = String(v)
      }
    }
  }
}

const COMPOSING_FLAG = '__qoreComposing'
const IME_BOUND_FLAG = '__qoreImeBound'

function bindImeGuard(el: Element): void {
  const host = el as unknown as Record<string, unknown>
  if (host[IME_BOUND_FLAG]) return
  host[IME_BOUND_FLAG] = true
  el.addEventListener('compositionstart', () => {
    host[COMPOSING_FLAG] = true
  })
  el.addEventListener('compositionend', () => {
    host[COMPOSING_FLAG] = false
  })
}

export function setAttribute(el: Element, key: string, value: unknown): void {
  if (key === 'class' || key === 'className') {
    className(el, value)
    return
  }
  if (key === 'style') {
    style(el as HTMLElement, value)
    return
  }
  if (key === 'ref' && typeof value === 'function') {
    runWithOwner(null, () => (value as (el: Element) => void)(el))
    return
  }
  if (key === 'value') {
    bindImeGuard(el)
    const host = el as unknown as Record<string, unknown>
    if (host[COMPOSING_FLAG]) return
    const nextStr = value === null || value === undefined ? '' : String(value)
    if (host.value !== nextStr) {
      host.value = nextStr
    }
    return
  }
  if (key === 'checked' || key === 'disabled' || key === 'selected') {
    ;(el as unknown as Record<string, unknown>)[key] = value
    if (key === 'disabled' || key === 'checked') {
      if (value) el.setAttribute(key, '')
      else el.removeAttribute(key)
    }
    return
  }
  const evMatch = key.match(EVENT_PREFIX)
  if (evMatch && typeof value === 'function') {
    const evName = evMatch[1].toLowerCase()
    if (delegatedEvents.has(evName)) {
      ;(el as unknown as Record<string, unknown>)[`$$${evName}`] = value
    } else {
      el.addEventListener(evName, value as EventListener)
    }
    return
  }
  if (key.startsWith('aria-') && typeof value === 'boolean') {
    el.setAttribute(key, String(value))
    return
  }
  if (value === null || value === undefined || value === false) {
    el.removeAttribute(key)
  } else if (value === true) {
    el.setAttribute(key, '')
  } else {
    el.setAttribute(key, String(value))
  }
}

export function spread(el: Element, props: Record<string, unknown> | null | undefined): void {
  if (!props || typeof props !== 'object') return
  const descriptors = Object.getOwnPropertyDescriptors(props)
  for (const key of Object.keys(descriptors)) {
    if (key === 'children') continue
    const desc = descriptors[key]
    if (desc.get) {
      createEffect(
        () => desc.get!.call(props),
        (val) => setAttribute(el, key, val),
      )
    } else if (key.startsWith('on') && typeof desc.value === 'function') {
      setAttribute(el, key, desc.value)
    } else if (key === 'ref' && typeof desc.value === 'function') {
      runWithOwner(null, () => (desc.value as (el: Element) => void)(el))
    } else {
      setAttribute(el, key, desc.value)
    }
  }
}

function dispatchDelegatedEvent(e: Event): void {
  const key = `$$${e.type}`
  let node = e.target as Node | null
  const origStop = e.stopPropagation.bind(e)
  let stopped = false
  e.stopPropagation = () => {
    stopped = true
    origStop()
  }
  while (node) {
    const handler = (node as unknown as Record<string, unknown>)[key]
    if (typeof handler === 'function') {
      ;(handler as (ev: Event) => void)(e)
      if (stopped) return
    }
    node = node.parentNode
  }
}

export function delegateEvents(eventNames: string[]): void {
  for (const raw of eventNames) {
    const name = raw.toLowerCase()
    if (!delegatedEvents.has(name)) {
      delegatedEvents.add(name)
      if (typeof document !== 'undefined') {
        document.addEventListener(name, dispatchDelegatedEvent)
      }
    }
  }
}
