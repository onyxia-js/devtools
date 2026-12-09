import "../../src/devtools/devtools.css";
import "./live-devtools.css";
import { useWindow } from "one/desktop";
import { useEffect, useState } from "react";
import type { ActionInfo } from "onyxia/actions";
import type { TweakEntry, TweakValue } from "onyxia/tweaks";
import { Icon } from "../../src/devtools/Icon";
import {
  type Command,
  isRecord,
  type Outcome,
} from "../../src/devtools/protocol";
import { type LiveSession, useLiveConnection } from "./live-connection.macos";

const sessionKey = (session: LiveSession) => `${session.relayId}:${session.id}`;
type Send = (command: Command) => Promise<Outcome>;

export default function LiveDevtools() {
  const { setLevel, setTitle } = useWindow();
  const { sessions, relayReady, send } = useLiveConnection();
  const [pinned, setPinned] = useState(false);
  const [selected, setSelected] = useState<string>();
  const current = sessions.find((session) => sessionKey(session) === selected);
  const title = current ? `DevTools — ${current.project}` : "DevTools";

  useEffect(() => {
    setTitle(title);
  }, [setTitle, title]);

  const soleSession =
    sessions.length === 1 ? sessionKey(sessions[0]) : undefined;
  useEffect(() => {
    if (selected || !soleSession) return;
    const timer = setTimeout(
      () => setSelected((choice) => choice ?? soleSession),
      200,
    );
    return () => clearTimeout(timer);
  }, [selected, soleSession]);

  return (
    <main className="devtools">
      <header className="dt-project live-header">
        <label className="live-visually-hidden" htmlFor="live-session">
          App session
        </label>
        <select
          id="live-session"
          className="dt-input dt-fill"
          value={current ? sessionKey(current) : ""}
          disabled={sessions.length === 0}
          onChange={(event) => setSelected(event.currentTarget.value)}
        >
          <option value="">
            {sessions.length > 0
              ? "Select an app"
              : selected
                ? "App disconnected"
                : "Waiting for app"}
          </option>
          {sessions.map((session) => (
            <option key={sessionKey(session)} value={sessionKey(session)}>
              {session.project} · {session.label} · {session.id.slice(0, 6)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="dt-button dt-icon-button dt-pin"
          aria-label="Keep on top"
          aria-pressed={pinned}
          onClick={() => {
            setLevel(pinned ? "normal" : "floating");
            setPinned(!pinned);
          }}
        >
          <Icon name="pin" />
        </button>
      </header>
      {current ? (
        <LiveSessionPanel
          key={sessionKey(current)}
          session={current}
          send={(command) => send(current, command)}
        />
      ) : (
        <p className="dt-empty" role="status">
          {sessions.length > 0
            ? "Select a running app session."
            : selected
              ? "App disconnected. Waiting to reconnect."
              : relayReady
                ? "Waiting for the app to connect."
                : "Start the sandbox with bun run devtools:sandbox."}
        </p>
      )}
    </main>
  );
}

function LiveSessionPanel({
  session,
  send,
}: {
  session: LiveSession;
  send: Send;
}) {
  const [tab, setTab] = useState<"Tweaks" | "Actions">("Tweaks");
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(command: Command) {
    setPending(true);
    setFeedback("");
    const outcome = await send(command);
    setFeedback(
      outcome.ok
        ? outcome.result
          ? JSON.stringify(outcome.result)
          : "Done"
        : outcome.message,
    );
    setPending(false);
  }

  return (
    <>
      <nav className="dt-nav" aria-label="DevTools panels">
        {(["Tweaks", "Actions"] as const).map((panel) => (
          <button
            key={panel}
            type="button"
            className="dt-tab live-tab"
            aria-pressed={tab === panel}
            onClick={() => {
              setFeedback("");
              setTab(panel);
            }}
          >
            {panel}
          </button>
        ))}
      </nav>
      <section className="dt-scroll dt-content dt-panel" aria-label={tab}>
        {tab === "Tweaks" ? (
          session.snapshot.tweaks.length ? (
            session.snapshot.tweaks.map((tweak) => (
              <TweakEditor
                key={tweak.id}
                tweak={tweak}
                pending={pending}
                set={(value) =>
                  submit({ type: "tweak.set", id: tweak.id, value })
                }
                revert={() => submit({ type: "tweak.revert", id: tweak.id })}
              />
            ))
          ) : (
            <p className="dt-empty">No mounted tweaks.</p>
          )
        ) : session.snapshot.actions.length ? (
          session.snapshot.actions.map((action) => (
            <ActionEditor
              key={action.id}
              action={action}
              pending={pending}
              run={(input) =>
                submit({ type: "action.run", id: action.id, input })
              }
            />
          ))
        ) : (
          <p className="dt-empty">No registered actions.</p>
        )}
      </section>
      {feedback && (
        <p role="status" className="live-feedback">
          {feedback}
        </p>
      )}
    </>
  );
}

function TweakEditor({
  tweak,
  pending,
  set,
  revert,
}: {
  tweak: TweakEntry;
  pending: boolean;
  set(value: TweakValue): Promise<void>;
  revert(): Promise<void>;
}) {
  const current = tweak.override ?? tweak.value;
  const [draft, setDraft] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const { input, name } = tweak;
  const number = input.type === "number";
  const saveText = (text: string) => {
    const value = number ? Number(text) : text;
    const rejected = number && (!text.trim() || !Number.isFinite(value));
    setInvalid(rejected);
    if (rejected) return;
    setDraft(undefined);
    void set(value);
  };

  return (
    <div className="dt-editor-row">
      <span className="live-tweak-name">{name}</span>
      {input.type === "boolean" ? (
        <input
          type="checkbox"
          aria-label={name}
          checked={current === true}
          disabled={pending}
          onChange={(event) => void set(event.currentTarget.checked)}
        />
      ) : input.type === "select" ? (
        <select
          className="dt-input"
          aria-label={name}
          disabled={pending}
          value={JSON.stringify(current)}
          onChange={(event) => {
            const selected = event.currentTarget.value;
            const value = input.options.find(
              (option) => JSON.stringify(option) === selected,
            );
            if (value !== undefined) void set(value);
          }}
        >
          {[...new Set(input.options)].map((option) => (
            <option key={JSON.stringify(option)} value={JSON.stringify(option)}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <>
          {input.type === "number" && typeof current === "number" && (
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
            className="dt-input live-tweak-value"
            aria-label={name}
            aria-invalid={invalid}
            inputMode={number ? "decimal" : "text"}
            defaultValue={String(current)}
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !pending && draft !== undefined)
                saveText(draft);
            }}
          />
          <button
            className="dt-button"
            type="button"
            disabled={pending || draft === undefined}
            aria-label={`Apply ${name}`}
            onClick={() => {
              if (draft !== undefined) saveText(draft);
            }}
          >
            Apply
          </button>
          {invalid && <span role="alert">Enter a number.</span>}
        </>
      )}
      {tweak.override !== null && (
        <button
          className="dt-button dt-icon-button"
          type="button"
          aria-label={`Revert ${name}`}
          disabled={pending}
          onClick={() => {
            setInvalid(false);
            setDraft(undefined);
            void revert();
          }}
        >
          <Icon name="revert" />
        </button>
      )}
    </div>
  );
}

function NumberStep({
  tweak,
  value,
  input,
  disabled,
  set,
}: {
  tweak: string;
  value: number;
  input: Extract<TweakEntry["input"], { type: "number" }>;
  disabled: boolean;
  set(value: number): Promise<void>;
}) {
  const step = input.step && input.step > 0 ? input.step : 1;
  const up = value + step;
  const down = value - step;

  return (
    <div className="dt-inline">
      <button
        className="dt-button dt-icon-button"
        type="button"
        aria-label={`Decrease ${tweak}`}
        disabled={
          disabled || !Number.isFinite(down) || down < (input.min ?? -Infinity)
        }
        onClick={() => void set(down)}
      >
        <Icon name="minus" />
      </button>
      <button
        className="dt-button dt-icon-button"
        type="button"
        aria-label={`Increase ${tweak}`}
        disabled={
          disabled || !Number.isFinite(up) || up > (input.max ?? Infinity)
        }
        onClick={() => void set(up)}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}

function ActionEditor({
  action,
  pending,
  run,
}: {
  action: ActionInfo;
  pending: boolean;
  run(input: Record<string, unknown>): Promise<void>;
}) {
  const [input, setInput] = useState("{}");
  const [error, setError] = useState(false);
  const hasInput =
    isRecord(action.input?.fields) &&
    Object.keys(action.input.fields).length > 0;

  function submit() {
    try {
      const value: unknown = hasInput ? JSON.parse(input) : {};
      if (isRecord(value)) {
        setError(false);
        void run(value);
        return;
      }
    } catch {}
    setError(true);
  }

  return (
    <article className="live-action">
      <h2>{action.title}</h2>
      <p>{action.description}</p>
      <p className="dt-meta">{action.effects.summary}</p>
      {hasInput && (
        <textarea
          className="dt-input"
          aria-label={`${action.title} arguments (JSON)`}
          defaultValue="{}"
          onInput={(event) => setInput(event.currentTarget.value)}
        />
      )}
      {!action.availability.ready && (
        <p>{action.availability.reason ?? "Action unavailable."}</p>
      )}
      {error && <p role="alert">Enter a JSON object.</p>}
      <button
        type="button"
        className="dt-button dt-primary"
        aria-label={`Run ${action.title}`}
        disabled={pending || !action.availability.ready}
        onClick={submit}
      >
        Run
      </button>
    </article>
  );
}
