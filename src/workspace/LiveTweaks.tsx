import { Popover as PopoverParts } from 'one/ui'
import { useState } from 'react'
import { ColorPicker } from 'onyxia/controls'
import { EasingEditor } from 'onyxia/controls'
import { isCubicBezier } from '../values.js'
import { SpringEditor } from 'onyxia/controls'
import { isSpringParameters } from '../values.js'
import { Slider, Switch } from 'onyxia/controls'
import { XYPad } from 'onyxia/controls'
import { isXYPoint } from '../values.js'
import { cx } from 'onyxia/cx'
import type { TweakEntry, TweakValue } from 'onyxia/tweaks'
import type { Command, Outcome } from '../protocol.js'
import type { DevtoolsTabProps } from '../ui/contributions.js'
import styles from '../ui/devtools.module.css'
import { Icon } from '../ui/Icon.js'

export function LiveTweaksPanel({ session, send }: Extract<DevtoolsTabProps, { mode: 'live' }>) {
  const [query, setQuery] = useState('')
  const { feedback, pending, submit } = useTweakCommands(send)

  return (
    <div className={styles.tabGrid}>
      <div className={cx(styles.toolbarCell, styles.toolbar, styles.editorToolbar)}>
        <input
          className={cx(styles.input, styles.fill)}
          aria-label="Filter tweaks"
          placeholder="Filter tweaks"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </div>
      <div className={styles.bodyCell}>
        <LiveTweaks
          entries={session.snapshot.tweaks}
          query={query}
          pending={pending}
          submit={submit}
        />
      </div>
      {feedback && (
        <p role="status" className={cx(styles.footerCell, styles.status)}>
          {feedback}
        </p>
      )}
    </div>
  )
}

export function useTweakCommands(send: (command: Command) => Promise<Outcome>) {
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)

  async function submitTweak(command: Command) {
    setPending(true)
    setFeedback('')
    try {
      const outcome = await send(command)

      setFeedback(outcome.ok ? 'Done' : outcome.message)
    } catch {
      setFeedback('Could not update the tweak.')
    } finally {
      setPending(false)
    }
  }

  return { feedback, pending, submit: submitTweak }
}

export function LiveTweaks({
  entries,
  query,
  pending,
  submit,
  empty = 'No mounted tweaks.',
  scoped = false,
}: {
  entries: readonly TweakEntry[]
  query: string
  pending: boolean
  submit(command: Command): Promise<void>
  empty?: string
  scoped?: boolean
}) {
  const filter = query.trim().toLowerCase()
  const groups = Map.groupBy(
    entries,
    ({ group }) => (typeof group === 'string' && group.trim()) || 'General',
  )

  const visibleGroups = Array.from(groups, ([group, tweaks]) => ({
    group,
    tweaks: group.toLowerCase().includes(filter)
      ? tweaks
      : tweaks.filter(({ name }) => name.toLowerCase().includes(filter)),
  })).filter(({ tweaks }) => tweaks.length > 0)

  const Heading = scoped ? 'h3' : 'h2'

  return (
    <div className={scoped ? undefined : styles.editorContent}>
      {visibleGroups.map(({ group, tweaks }) => (
        <section className={styles.editorGroup} key={group}>
          <Heading className={styles.editorHeading}>{group}</Heading>
          {tweaks.map((tweak) => (
            <TweakEditor
              key={tweak.id}
              tweak={tweak}
              pending={pending}
              set={(value) => submit({ type: 'tweak.set', id: tweak.id, value })}
              revert={() => submit({ type: 'tweak.revert', id: tweak.id })}
            />
          ))}
        </section>
      ))}
      {visibleGroups.length === 0 && (
        <p className={styles.empty}>{entries.length ? 'No tweaks match your filter.' : empty}</p>
      )}
    </div>
  )
}

function TweakEditor({
  tweak,
  pending,
  set,
  revert,
}: {
  tweak: TweakEntry
  pending: boolean
  set(value: TweakValue): Promise<void>
  revert(): Promise<void>
}) {
  const current = tweak.override ?? tweak.value
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const { input, name } = tweak
  const number = input.type === 'number'
  const bounds =
    input.type === 'number' &&
    input.min !== undefined &&
    input.max !== undefined &&
    Number.isFinite(input.min) &&
    Number.isFinite(input.max) &&
    input.max > input.min
      ? { min: input.min, max: input.max }
      : undefined

  const saveText = (text: string) => {
    const value = number ? Number(text) : text
    const rejected = number && (!text.trim() || !Number.isFinite(value))

    setInvalid(rejected)
    if (rejected) {
      return
    }

    setDraft(undefined)
    void set(value)
  }

  return (
    <div>
      <div className={cx(styles.editorRow, tweak.override !== null && styles.dirty)}>
        <span className={styles.fill}>{name}</span>
        <div className={styles.editorValue}>
          {input.type === 'boolean' ? (
            <Switch
              size="small"
              aria-label={name}
              checked={current === true}
              disabled={pending}
              onCheckedChange={(checked) => void set(checked)}
            />
          ) : input.type === 'color' && typeof current === 'string' ? (
            <TweakColor
              name={name}
              value={current}
              disabled={pending}
              commit={(value) => void set(value)}
            />
          ) : input.type === 'select' ? (
            <select
              className={styles.input}
              aria-label={name}
              disabled={pending}
              value={JSON.stringify(current)}
              onChange={(event) => {
                const selected = event.currentTarget.value
                const value = input.options.find((option) => JSON.stringify(option) === selected)

                if (value !== undefined) {
                  void set(value)
                }
              }}
            >
              {[...new Set(input.options)].map((option) => (
                <option key={JSON.stringify(option)} value={JSON.stringify(option)}>
                  {option}
                </option>
              ))}
            </select>
          ) : input.type === 'xy' || input.type === 'easing' || input.type === 'spring' ? null : (
            <>
              {input.type === 'number' && typeof current === 'number' && (
                <NumberStep
                  tweak={name}
                  value={current}
                  input={input}
                  disabled={pending}
                  set={set}
                />
              )}
              <input
                key={String(current)}
                className={styles.input}
                aria-label={name}
                aria-invalid={invalid}
                inputMode={number ? 'decimal' : 'text'}
                defaultValue={String(current)}
                onInput={(event) => setDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !pending && draft !== undefined) {
                    saveText(draft)
                  }
                }}
              />
              <button
                className={styles.button}
                type="button"
                disabled={pending || draft === undefined}
                aria-label={`Apply ${name}`}
                onClick={() => {
                  if (draft !== undefined) {
                    saveText(draft)
                  }
                }}
              >
                Apply
              </button>
            </>
          )}
        </div>
        <button
          className={cx(styles.button, styles.iconButton, styles.revert)}
          type="button"
          aria-label={`Revert ${name}`}
          disabled={pending || tweak.override === null}
          onClick={() => {
            setInvalid(false)
            setDraft(undefined)
            void revert()
          }}
        >
          <Icon name="revert" />
        </button>
      </div>
      {input.type === 'spring' && isSpringParameters(current) && (
        <SpringEditor
          className={styles.tweakSpring}
          label={name}
          value={current}
          disabled={pending}
          onValueChange={(spring) => void set(spring)}
        />
      )}
      {input.type === 'easing' && isCubicBezier(current) && (
        <EasingEditor
          className={styles.tweakEasing}
          label={name}
          value={current}
          disabled={pending}
          onValueChange={(curve) => void set(curve)}
        />
      )}
      {input.type === 'xy' && isXYPoint(current) && (
        <XYPad
          className={styles.tweakPad}
          label={name}
          value={current}
          xAxis={input.xAxis}
          yAxis={input.yAxis}
          disabled={pending}
          onValueChange={(point) => void set(point)}
        />
      )}
      {input.type === 'number' && bounds && typeof current === 'number' && (
        <TweakSlider
          name={name}
          value={current}
          min={bounds.min}
          max={bounds.max}
          step={input.step}
          disabled={pending}
          commit={(value) => {
            setDraft(undefined)
            setInvalid(false)
            void set(value)
          }}
        />
      )}
      {invalid && (
        <p className={styles.error} role="alert">
          Enter a number.
        </p>
      )}
    </div>
  )
}

function TweakSlider({
  name,
  value,
  min,
  max,
  step,
  disabled,
  commit,
}: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  disabled: boolean
  commit(value: number): void
}) {
  const [preview, setPreview] = useState<number>()

  return (
    <Slider
      className={styles.tweakSlider}
      aria-label={`Adjust ${name}`}
      value={preview ?? value}
      min={min}
      max={max}
      step={step && Number.isFinite(step) && step > 0 ? step : 1}
      disabled={disabled}
      onValueChange={setPreview}
      onValueCommit={(next) => {
        setPreview(undefined)
        if (next !== value) {
          commit(next)
        }
      }}
    />
  )
}

function TweakColor({
  name,
  value,
  disabled,
  commit,
}: {
  name: string
  value: string
  disabled: boolean
  commit(value: string): void
}) {
  const [preview, setPreview] = useState<string>()

  return (
    <PopoverParts.Root
      onOpenChange={(open) => {
        if (!open) {
          setPreview(undefined)
        }
      }}
    >
      <PopoverParts.Trigger
        className={cx(styles.button, styles.tweakColor)}
        aria-label={`Edit ${name}, ${value}`}
        disabled={disabled}
      >
        <span className={styles.tweakSwatch} style={{ backgroundColor: value }} />
        <code>{value}</code>
      </PopoverParts.Trigger>
      <PopoverParts.Viewport>
        <PopoverParts.Popup
          className={cx(styles.menu, styles.tweakColorPopup)}
          side="bottom"
          align="end"
        >
          <PopoverParts.Title className={styles.editorHeading}>{name}</PopoverParts.Title>
          <ColorPicker
            label={name}
            format="hex"
            value={preview ?? value}
            showAlpha
            disabled={disabled}
            onValueChange={setPreview}
            onValueCommit={(next) => {
              setPreview(undefined)
              if (next !== value) {
                commit(next)
              }
            }}
          />
        </PopoverParts.Popup>
      </PopoverParts.Viewport>
    </PopoverParts.Root>
  )
}

function NumberStep({
  tweak,
  value,
  input,
  disabled,
  set,
}: {
  tweak: string
  value: number
  input: Extract<TweakEntry['input'], { type: 'number' }>
  disabled: boolean
  set(value: number): Promise<void>
}) {
  const step = input.step && input.step > 0 ? input.step : 1
  const up = value + step
  const down = value - step

  return (
    <div className={styles.inline}>
      <button
        className={cx(styles.button, styles.iconButton)}
        type="button"
        aria-label={`Decrease ${tweak}`}
        disabled={disabled || !Number.isFinite(down) || down < (input.min ?? -Infinity)}
        onClick={() => void set(down)}
      >
        <Icon name="minus" />
      </button>
      <button
        className={cx(styles.button, styles.iconButton)}
        type="button"
        aria-label={`Increase ${tweak}`}
        disabled={disabled || !Number.isFinite(up) || up > (input.max ?? Infinity)}
        onClick={() => void set(up)}
      >
        <Icon name="plus" />
      </button>
    </div>
  )
}
