import { useCallback, useRef } from 'react'
import type { InspectedElement, InspectValue } from '../../protocol.js'
import type { DevtoolsInspector } from '../index.js'

/** Data an app exposes when a developer picks this component's host element. */
export interface DevtoolsElementOptions {
  /** Component name shown above the inspector sections. */
  name: string
  /** Props approved for capture. Plain objects and arrays expand in DevTools. */
  props?: Readonly<Record<string, unknown>>
  /** IDs passed to useTweak for controls that affect this component. */
  tweakIds?: readonly string[]
}

const registrations = new WeakMap<Element, DevtoolsElementOptions>()

/**
 * Attach to a web element's ref to expose component props and related tweaks in development.
 *
 * @featured
 */
export function useDevtoolsElement(options: DevtoolsElementOptions) {
  const current = useRef<Element | null>(null)

  return useCallback(
    (element: Element | null): void => {
      if (current.current) {
        registrations.delete(current.current)
      }

      current.current = element
      if (element && process.env.NODE_ENV === 'development') {
        registrations.set(element, options)
      }
    },
    [options],
  )
}

function captureProps(input: Readonly<Record<string, unknown>>) {
  let remaining = 150

  function read(value: unknown, depth: number): InspectValue {
    if (--remaining < 0 || depth === 0) {
      return '…'
    }

    if (value === null || typeof value === 'boolean') {
      return value
    }

    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : String(value)
    }

    if (typeof value === 'string') {
      return value.slice(0, 256)
    }

    if (typeof value === 'function') {
      return '[Function]'
    }

    if (Array.isArray(value)) {
      return Array.from({ length: Math.min(value.length, 25, remaining) }, (_, index) =>
        read(Object.getOwnPropertyDescriptor(value, index)?.value, depth - 1),
      )
    }

    if (typeof value === 'object') {
      const prototype: unknown = Object.getPrototypeOf(value)

      return prototype === Object.prototype || prototype === null
        ? fields(value, depth - 1)
        : '[Object]'
    }

    return String(value).slice(0, 256)
  }

  function fields(value: object, depth: number): Record<string, InspectValue> {
    const result: Record<string, InspectValue> = Object.create(null)

    for (const key of Object.keys(value)) {
      if (remaining < 1) {
        break
      }

      const descriptor = Object.getOwnPropertyDescriptor(value, key)

      result[key.slice(0, 100)] =
        descriptor && 'value' in descriptor ? read(descriptor.value, depth) : '[Accessor]'

      if (descriptor && !('value' in descriptor)) {
        remaining--
      }
    }

    return result
  }

  return fields(input, 5)
}

function captureStyles(element: Element, view: Window) {
  const computed = view.getComputedStyle(element)
  const styles: Record<string, string> = {}
  let budget = 30 * 1024

  for (let index = 0; index < computed.length; index++) {
    const name = computed.item(index)

    if (name.startsWith('--') || name === 'content') {
      continue
    }

    const value = computed.getPropertyValue(name)

    if (!value || /url\s*\(/i.test(value)) {
      continue
    }

    const cost = JSON.stringify(name).length + JSON.stringify(value).length + 2

    if (cost > budget) {
      continue
    }

    budget -= cost
    styles[name] = value
  }

  return styles
}

/**
 * Create an inspector for the current browser document to pass to the DevTools bridge.
 *
 * @featured
 */
export function createWebDevtoolsInspector(): DevtoolsInspector {
  let selection: { element: Element; id: number } | undefined
  let nextId = 0
  let stop: (() => void) | undefined

  function cancel() {
    stop?.()
    stop = undefined
  }

  return {
    start(onChange) {
      cancel()

      const overlay = document.createElement('div')

      overlay.setAttribute('aria-hidden', 'true')
      Object.assign(overlay.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483647',
        boxSizing: 'border-box',
        background: 'rgba(56, 132, 255, 0.18)',
        border: '2px solid #3884ff',
        display: 'none',
      })

      document.documentElement.append(overlay)

      function target(event: Event) {
        // The composed path keeps open shadow roots pickable.
        return event.composedPath().find((node): node is Element => node instanceof Element)
      }

      function finish() {
        cancel()
        onChange()
      }

      function hover(event: PointerEvent) {
        const element = target(event)

        if (!element) {
          return
        }

        const { left, top, width, height } = element.getBoundingClientRect()

        Object.assign(overlay.style, {
          display: 'block',
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        })
      }

      function suppress(event: Event) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }

      function pick(event: MouseEvent) {
        if (event.button !== 0) {
          return
        }

        const element = target(event)

        if (!element) {
          return
        }

        suppress(event)
        selection = { element, id: ++nextId }
        finish()
      }

      function keydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
          suppress(event)
          finish()
        }
      }

      function hide() {
        overlay.style.display = 'none'
      }

      const events = new AbortController()
      const options = { capture: true, signal: events.signal }

      window.addEventListener('pointermove', hover, options)
      window.addEventListener('pointerdown', suppress, options)
      window.addEventListener('pointerup', suppress, options)
      window.addEventListener('click', pick, options)
      window.addEventListener('keydown', keydown, options)
      window.addEventListener('scroll', hide, options)
      window.addEventListener('pagehide', finish, options)
      document.documentElement.addEventListener('pointerleave', hide, options)

      const timer = window.setTimeout(finish, 30_000)

      stop = () => {
        events.abort()
        window.clearTimeout(timer)
        overlay.remove()
      }
    },
    cancel,
    clear() {
      cancel()
      selection = undefined
    },
    read() {
      const picking = stop !== undefined

      if (!selection?.element.isConnected) {
        selection = undefined
        return { picking }
      }

      const { element, id } = selection
      const metadata = registrations.get(element)
      const tag = element.localName
      const classes = Array.from(element.classList)
        .slice(0, 64)
        .map((name) => name.slice(0, 160))

      const selector = element.id
        ? `${tag}#${CSS.escape(element.id.slice(0, 160))}`
        : [tag, ...classes.slice(0, 3).map((name) => CSS.escape(name))].join('.')

      const picked: InspectedElement = {
        id,
        name: metadata?.name.slice(0, 160) || tag,
        selector,
        classes,
        tweakIds: metadata?.tweakIds?.slice(0, 32).filter((id) => id.length <= 4096) ?? [],
        props: metadata?.props && captureProps(metadata.props),
        styles: captureStyles(element, window),
      }

      return { picking, element: picked }
    },
  }
}
