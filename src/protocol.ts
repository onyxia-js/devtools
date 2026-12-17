import * as z from 'zod/mini'
import type { AppCommandInfo } from 'onyxia/app-commands'
import { isCubicBezier } from './values.js'
import { type CubicBezier } from 'onyxia/controls'
import { isSpringParameters } from './values.js'
import { type SpringParameters } from 'onyxia/controls'

import { isXYAxis, isXYPoint } from './values.js'
import { type XYAxis, type XYPoint } from 'onyxia/controls'

import type { TweakEntry } from 'onyxia/tweaks'
import type { StyleCall } from './style-calls.js'

/** Wire version shared by discovery records and relay frames. */
export const protocolVersion = 1
export const maxFrameSize = 256 * 1024
export const maxLogLine = 2000
export const maxSessionLogs = 200

const idSchema = z.string().check(z.regex(/^[\w:./-]{1,256}$/))
const grantSchema = z.string().check(z.regex(/^[\da-f]{64}$/))
const loopbackSocketSchema = z.string().check(
  z.regex(/^ws:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/),
  z.refine((value) => Number(value.slice(value.lastIndexOf(':') + 1)) <= 65535),
)

const recordSchema = z.custom<Record<string, unknown>>(isRecord)
const scalarTweakValueSchema = z.union([z.string(), z.boolean(), z.number()])
const xyPointSchema = z.custom<XYPoint>(isXYPoint)
const cubicBezierSchema = z.custom<CubicBezier>(isCubicBezier)
const springParametersSchema = z.custom<SpringParameters>(isSpringParameters)
const tweakValueSchema = z.union([
  scalarTweakValueSchema,
  xyPointSchema,
  cubicBezierSchema,
  springParametersSchema,
])

const frameSchema = z.object({ v: z.literal(protocolVersion), type: z.string() })

const commandIdSchema = z.string().check(z.minLength(1), z.maxLength(4096))
const commandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('action.run'),
    id: commandIdSchema,
    input: recordSchema,
  }),
  z.object({
    type: z.literal('tweak.set'),
    id: commandIdSchema,
    value: tweakValueSchema,
  }),
  z.object({ type: z.literal('tweak.revert'), id: commandIdSchema }),
  z.object({
    type: z.literal(['inspect.start', 'inspect.cancel', 'inspect.clear']),
  }),
])

const outcomeSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), result: z.optional(recordSchema) }),
  z.object({ ok: z.literal(false), message: z.string() }),
])

const discoveryRecordSchema = z.object({
  v: z.literal(protocolVersion),
  instanceId: idSchema,
  project: z.string(),
  endpoint: loopbackSocketSchema,
  panelGrant: grantSchema,
})

const logEntrySchema = z.object({
  at: z.string().check(z.maxLength(32)),
  level: z.enum(['info', 'warn', 'error']),
  line: z.string().check(z.maxLength(maxLogLine)),
})

const inspectionSchema = z.object({
  picking: z.boolean(),
  element: z.optional(
    z.object({
      id: z.int(),
      name: z.string(),
      selector: z.string(),
      classes: z.array(z.string()),
      tweakIds: z.array(z.string()),
      props: z.optional(recordSchema.check(z.refine((props) => isInspectValue(props, 6)))),
      styles: recordSchema.check(
        z.refine((styles) => Object.values(styles).every((value) => typeof value === 'string')),
      ),
    }),
  ),
})

const tweakEntryFields = { id: z.string(), name: z.string() }
const xyAxisSchema = z.custom<XYAxis>(isXYAxis)
const tweakEntrySchema = z.union([
  z.object({
    ...tweakEntryFields,
    input: z.object({ type: z.literal('spring') }),
    value: springParametersSchema,
    override: z.nullable(springParametersSchema),
  }),
  z.object({
    ...tweakEntryFields,
    input: z.discriminatedUnion('type', [
      z.object({ type: z.enum(['number', 'string', 'boolean', 'color']) }),
      z.object({
        type: z.literal('select'),
        options: z.array(z.union([z.string(), z.number()])),
      }),
    ]),
    value: scalarTweakValueSchema,
    override: z.nullable(scalarTweakValueSchema),
  }),
  z.object({
    ...tweakEntryFields,
    input: z.object({
      type: z.literal('xy'),
      xAxis: xyAxisSchema,
      yAxis: xyAxisSchema,
    }),
    value: xyPointSchema,
    override: z.nullable(xyPointSchema),
  }),
  z.object({
    ...tweakEntryFields,
    input: z.object({ type: z.literal('easing') }),
    value: cubicBezierSchema,
    override: z.nullable(cubicBezierSchema),
  }),
])

// The workspace uses metadata beyond the fields checked here, so callers keep
// the original snapshot.
const snapshotSchema = z.object({
  actions: z.array(
    z.object({
      id: idSchema,
      title: z.string(),
      description: z.optional(z.string()),
      effects: z.optional(z.object({ summary: z.optional(z.string()) })),
      availability: z.object({
        ready: z.boolean(),
        reason: z.optional(z.string()),
      }),
      input: z.optional(recordSchema),
    }),
  ),
  tweaks: z.array(tweakEntrySchema),
  styles: z.optional(
    z.array(
      z.object({
        location: z.string(),
        source: z.string(),
        className: z.string(),
      }),
    ),
  ),
  inspection: z.optional(inspectionSchema),
})

const sessionSchema = z.object({
  id: idSchema,
  label: z.string(),
  snapshot: snapshotSchema,
})

export type Command = z.infer<typeof commandSchema>
export type Outcome = z.infer<typeof outcomeSchema>
export type DiscoveryRecord = z.infer<typeof discoveryRecordSchema>
export type LogEntry = z.infer<typeof logEntrySchema>
export type LogRecord = LogEntry & { id: number }

export type InspectValue =
  | null
  | boolean
  | number
  | string
  | InspectValue[]
  | { [key: string]: InspectValue }

export type InspectedElement = {
  id: number
  name: string
  selector: string
  classes: string[]
  tweakIds: string[]
  props?: Record<string, InspectValue>
  styles: Record<string, string>
}

export type Inspection = {
  picking: boolean
  element?: InspectedElement
}

export type Snapshot = {
  actions: AppCommandInfo[]
  tweaks: readonly TweakEntry[]
  styles?: StyleCall[]
  inspection?: Inspection
}

export type Session = {
  id: string
  label: string
  snapshot: Snapshot
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseFrame(text: unknown) {
  if (typeof text !== 'string' || text.length > maxFrameSize) {
    return
  }

  try {
    const value: unknown = JSON.parse(text)

    // The frame's payload is validated by the receiver based on its message type.
    if (isRecord(value) && frameSchema.safeParse(value).success) {
      return value
    }
  } catch {}
}

export function encodeFrame(type: string, fields: object = {}) {
  const text = JSON.stringify({ ...fields, v: protocolVersion, type })

  if (text.length > maxFrameSize) {
    throw new Error('DevTools frame is too large.')
  }

  return text
}

export function isId(value: unknown): value is string {
  return idSchema.safeParse(value).success
}

export function isGrant(value: unknown): value is string {
  return grantSchema.safeParse(value).success
}

export function isLoopbackSocket(value: unknown): value is string {
  return loopbackSocketSchema.safeParse(value).success
}

export function parseCommand(value: unknown): Command | undefined {
  const result = commandSchema.safeParse(value)

  return result.success ? result.data : undefined
}

function isInspectValue(value: unknown, depth: number): boolean {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true
  }

  return (
    depth > 0 &&
    (Array.isArray(value) || isRecord(value)) &&
    Object.values(value).every((child) => isInspectValue(child, depth - 1))
  )
}

export function isSnapshot(value: unknown): value is Snapshot {
  return snapshotSchema.safeParse(value).success
}

export function isOutcome(value: unknown): value is Outcome {
  return outcomeSchema.safeParse(value).success
}

export function isDiscoveryRecord(value: unknown): value is DiscoveryRecord {
  return discoveryRecordSchema.safeParse(value).success
}

export function isSession(value: unknown): value is Session {
  return sessionSchema.safeParse(value).success
}

export function isLogEntry(value: unknown): value is LogEntry {
  return logEntrySchema.safeParse(value).success
}
