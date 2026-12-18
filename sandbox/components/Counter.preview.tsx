import { useState, useEffect } from 'react'
import { useTweak } from 'onyxia/tweaks'
import { preview, usePreview } from '@onyxia-js/devtools/preview'

function Counter({
  start,
  disabled,
  tone,
}: {
  start: number
  disabled: boolean
  tone: 'blue' | 'red'
}) {
  const [count, set] = useState(0)
  const step = useTweak(1, { name: 'Step', input: { type: 'number', min: 1, max: 10 } })
  const scope = usePreview()
  function increment() {
    set((n) => n + step)
    scope.log('Incremented by ' + step)
  }
  useEffect(
    () => (disabled ? undefined : scope.register('Increment', increment)),
    [scope, disabled, step],
  )
  return (
    <button style={{ color: tone }} disabled={disabled} onClick={increment}>
      Count {start + count}
    </button>
  )
}
const counter = preview(Counter, { tone: ['blue', 'red'] })
export const Primary = counter({ start: 0, disabled: false, tone: 'blue' })
export const Disabled = counter({ start: 10, disabled: true, tone: 'red' })
export function Interactive() {
  return <Counter start={42} disabled={false} tone="red" />
}
