import { type LogEntry, maxLogLine } from '../protocol.js'

const listeners = new Set<(entry: LogEntry) => void>()
const methods = ['log', 'info', 'warn', 'error'] as const
let restore: (() => void) | undefined
let forwarding = false

function format(value: unknown): string {
  try {
    if (value instanceof Error) {
      return value.stack ?? value.message
    }

    if (typeof value === 'object' && value !== null) {
      return JSON.stringify(value) ?? String(value)
    }

    return String(value)
  } catch {
    return '[unserializable value]'
  }
}

export function subscribeConsole(listener: (entry: LogEntry) => void) {
  listeners.add(listener)

  if (!restore) {
    const restores = methods.map((method) => {
      const original = console[method]
      const wrapped = (...values: unknown[]) => {
        original.apply(console, values)
        if (forwarding) {
          return
        }

        forwarding = true
        try {
          const entry: LogEntry = {
            at: new Date().toISOString(),
            level: method === 'log' ? 'info' : method,
            line: values.map(format).join(' ').slice(0, maxLogLine),
          }

          for (const receive of listeners) {
            receive(entry)
          }
        } finally {
          forwarding = false
        }
      }

      console[method] = wrapped
      return () => {
        if (console[method] === wrapped) {
          console[method] = original
        }
      }
    })

    restore = () => {
      for (const reset of restores) {
        reset()
      }
    }
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      restore?.()
      restore = undefined
    }
  }
}
