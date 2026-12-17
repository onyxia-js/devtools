import { cx } from 'onyxia/cx'
import styles from '../ui/devtools.module.css'
import { Menu } from '../ui/menu.js'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../ui/Icon.js'
import { type Action, actionGroups } from './demo.js'

export type ActionResult = {
  action: Action
  failed: boolean
  data: string | Record<string, string | boolean>
}

export function ActionsPanel({
  results,
  run,
}: {
  results: ActionResult[]
  run: (action: Action, input?: Record<string, string>) => void
}) {
  const [action, setAction] = useState<Action>()
  const [detail, setDetail] = useState<string>()
  const [input, setInput] = useState<Record<string, string>>({})
  const firstField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (action) {
      firstField.current?.focus()
    }
  }, [action])

  const result = results.find((item) => item.action.id === (action?.id ?? detail))

  if (action) {
    return (
      <form
        className={styles.tabGrid}
        onSubmit={(event) => {
          event.preventDefault()
          run(action, input)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setAction(undefined)
          }
        }}
      >
        <div className={styles.bodyCell}>
          <div className={cx(styles.content, styles.form)}>
            <button
              type="button"
              className={styles.button}
              aria-label="Back to actions"
              onClick={() => setAction(undefined)}
            >
              <Icon name="left" /> Back to actions <kbd className={styles.meta}>Esc</kbd>
            </button>
            <h2>{action.title}</h2>
            <p className={styles.meta}>{action.description}</p>
            {action.fields?.map((field, index) => (
              <label key={field.id} className={styles.field}>
                {field.label}
                <input
                  className={styles.input}
                  ref={index === 0 ? firstField : undefined}
                  value={input[field.id]}
                  required
                  onChange={(event) =>
                    setInput({
                      ...input,
                      [field.id]: event.currentTarget.value,
                    })
                  }
                />
              </label>
            ))}
            {result && <Result result={result} />}
          </div>
        </div>
        <footer className={cx(styles.footerCell, styles.actionFooter)}>
          <button
            className={cx(styles.button, styles.primary)}
            type="submit"
            aria-label="Run action"
          >
            <Icon name="play" /> Run action <kbd>Enter</kbd>
          </button>
        </footer>
      </form>
    )
  }

  return (
    <div className={styles.tabGrid}>
      <div className={styles.bodyCell}>
        <div className={cx(styles.content, styles.actionList)}>
          {actionGroups.map((group) => (
            <section key={group.title}>
              <h2 className={styles.actionGroupTitle}>{group.title}</h2>
              {group.actions.map((item) => {
                const outcome = results.find((result) => result.action.id === item.id)

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.actionRow}
                    onClick={() => {
                      if (item.fields) {
                        setInput(
                          Object.fromEntries(item.fields.map((field) => [field.id, field.initial])),
                        )

                        setAction(item)
                      } else {
                        run(item)
                      }
                    }}
                  >
                    <span>{item.title}</span>
                    <span className={styles.meta}>
                      {outcome
                        ? outcome.failed
                          ? 'Failed'
                          : 'Succeeded'
                        : item.fields
                          ? 'Configure'
                          : 'Run'}
                    </span>
                  </button>
                )
              })}
            </section>
          ))}
          {result && (
            <Result key={result.action.id} result={result} close={() => setDetail(undefined)} />
          )}
        </div>
      </div>
      {results.length > 0 && (
        <footer className={cx(styles.footerCell, styles.actionFooter)}>
          <Menu.Root>
            <Menu.Trigger className={styles.button}>
              Results <Icon name="down" />
            </Menu.Trigger>
            <Menu.Popup className={styles.menu} side="top" align="end">
              {results.map(({ action }) => (
                <Menu.Item
                  className={styles.menuItem}
                  key={action.id}
                  onClick={() => setDetail(action.id)}
                >
                  {action.title}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Root>
        </footer>
      )}
    </div>
  )
}

function Result({ result, close }: { result: ActionResult; close?: () => void }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className={styles.outcome} aria-label={`${result.action.title} result`}>
      <div className={styles.inline}>
        <strong
          className={cx(
            result.failed ? styles.error : styles.success,
            styles.fill,
            styles.outcomeStatus,
          )}
          role="status"
        >
          {result.failed ? 'Failed' : 'Succeeded'}
        </strong>
        {!result.failed && (
          <button
            className={styles.button}
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Hide details' : 'Details'}
          </button>
        )}
        {close && (
          <button type="button" className={styles.button} onClick={close}>
            Dismiss
          </button>
        )}
      </div>
      {(expanded || result.failed) && (
        <pre>
          {typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}
        </pre>
      )}
    </section>
  )
}
