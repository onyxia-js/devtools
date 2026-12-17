import { runAppCommand, useAppCommand } from 'onyxia/app-commands'
import { formatCubicBezier } from 'onyxia/controls'
import { createTweakStore, TweakProvider, useTweak } from 'onyxia/tweaks'
import { useReducedMotion } from 'one'
import { useValue, Values } from 'one/values'
import { useState } from 'react'
import { DevtoolsBridge } from '../components/DevtoolsBridge'
import { InspectableCounter } from '../components/InspectableCounter'

function Counter() {
  const step = useTweak(
    1,
    { name: 'Step', input: { type: 'number', min: 1, max: 10 } },
    'demo.counter.step',
  )

  const accent = useTweak('#2563eb', { name: 'Accent' }, 'demo.counter.accent')
  const emphasized = useTweak(false, { name: 'Emphasize count' }, 'demo.counter.emphasis')
  const offset = useTweak(
    { x: 0, y: 0 },
    {
      name: 'Count offset',
      input: {
        type: 'xy',
        xAxis: { min: -20, max: 20, step: 1 },
        yAxis: { min: -12, max: 12, step: 1 },
      },
    },
    'demo.counter.offset',
  )

  const easing = useTweak(
    [0.25, 0.1, 0.25, 1],
    { name: 'Count easing', input: { type: 'easing' } },
    'demo.counter.easing',
  )

  const spring = useTweak(
    { stiffness: 170, damping: 18 },
    { name: 'Count spring', input: { type: 'spring' } },
    'demo.counter.spring',
  )

  const scale = useValue(1)
  const reducedMotion = useReducedMotion()
  const [count, setCount] = useState(0)

  useAppCommand({
    id: 'demo.increment',
    title: 'Increment',
    description: 'Increment the demo counter by the current step.',
    effects: { summary: 'Changes the count', appState: true },
    run() {
      setCount((previous) => previous + step)
      if (!reducedMotion) {
        scale.set(0.86)
        void scale.setSource(Values.spring(1, { ...spring, mass: 1 }))
      }
    },
  })

  return (
    <div
      motion={{ scale }}
      style={{
        color: accent,
        fontWeight: emphasized ? 700 : 400,
        position: 'relative',
        left: offset.x,
        top: offset.y,
        transitionProperty: 'left, top',
        transitionDuration: '450ms',
        transitionTimingFunction: formatCubicBezier(easing),
      }}
    >
      <InspectableCounter
        count={count}
        step={step}
        offset={offset}
        easing={easing}
        spring={spring}
      />
    </div>
  )
}

export default function DevtoolsApiExample() {
  const [tweaks] = useState(createTweakStore)
  const [mounted, setMounted] = useState(true)
  const [status, setStatus] = useState('')

  return (
    <main style={{ padding: 16 }}>
      <h1>DevTools API example</h1>
      {process.env.NODE_ENV === 'development' && <DevtoolsBridge tweaks={tweaks} />}
      <TweakProvider store={tweaks}>{mounted && <Counter />}</TweakProvider>
      {process.env.NODE_ENV === 'production' ? (
        <p data-testid="live-tweaks-unavailable">
          Live tweaks are available in development builds.
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              const step = tweaks.entries().find((entry) => entry.name === 'Step')

              if (step) {
                tweaks.set(step.id, 2)
              }
            }}
          >
            Set step to 2
          </button>
          <button type="button" onClick={() => tweaks.revert()}>
            Revert step
          </button>
        </>
      )}
      <button
        type="button"
        onClick={async () => {
          const result = await runAppCommand('demo.increment')

          setStatus(result.status)
        }}
      >
        Run increment
      </button>
      <button type="button" onClick={() => setMounted(!mounted)}>
        {mounted ? 'Unmount counter' : 'Mount counter'}
      </button>
      <p role="status" data-testid="api-status">
        {status}
      </p>
    </main>
  )
}
