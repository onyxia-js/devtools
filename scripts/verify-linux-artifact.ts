import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { desktopReleaseVersion } from './desktop-release-version.ts'

const commit = /^[a-f0-9]{40}$/
const digest = /^[a-f0-9]{64}$/
const run = /^[1-9]\d*$/
const appIdPattern = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_-]*){2,}$/

export async function verifyLinuxArtifact(
  directory: string,
  expected: { tag: string; sourceSha: string; workflowSha: string; runId: string; appId: string },
) {
  const record: unknown = JSON.parse(await readFile(join(directory, 'flatpak-provenance.json'), 'utf8'))
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error('Invalid provenance')
  }
  const fields = record as Record<string, unknown>
  const app = fields.appBuild
  if (!app || typeof app !== 'object' || Array.isArray(app)) {
    throw new Error('Missing pinned app provenance')
  }
  const appFields = app as Record<string, unknown>
  const { sourceSha, workflowSha, buildRunId, sourceRunId, version, appId, bundle, sha256 } = fields
  const { runtimeRunId, sourceSha: appSourceSha, workflowSha: appWorkflowSha, buildRunId: appRunId, sha256: appSha } = appFields
  if (
    typeof sourceSha !== 'string' || !commit.test(sourceSha) ||
    typeof workflowSha !== 'string' || !commit.test(workflowSha) ||
    typeof buildRunId !== 'string' || !run.test(buildRunId) ||
    typeof sourceRunId !== 'string' || !run.test(sourceRunId) ||
    typeof runtimeRunId !== 'string' || !run.test(runtimeRunId) ||
    typeof appWorkflowSha !== 'string' || !commit.test(appWorkflowSha) ||
    typeof appSha !== 'string' || !digest.test(appSha) ||
    typeof version !== 'string' || typeof appId !== 'string' || appId.length > 255 ||
    !appIdPattern.test(appId) || appId === 'dev.onyxia.Devtools.Experiment' ||
    bundle !== 'onyxia-devtools-experiment.flatpak' ||
    typeof sha256 !== 'string' || !digest.test(sha256)
  ) {
    throw new Error('Invalid provenance fields')
  }
  desktopReleaseVersion(expected.tag, version, buildRunId)
  if (
    sourceSha !== expected.sourceSha || workflowSha !== expected.workflowSha ||
    buildRunId !== expected.runId || appId !== expected.appId ||
    appSourceSha !== sourceSha || appRunId !== sourceRunId
  ) {
    throw new Error('Artifact does not match the release, build, or app source')
  }
  const path = join(directory, bundle)
  if (!(await lstat(path)).isFile()) {
    throw new Error('Bundle must be a regular file')
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== sha256) throw new Error('Bundle checksum mismatch')
  return { bundle, sourceRunId, runtimeRunId, appWorkflowSha, sourceSha, appId, version }
}

if (import.meta.main) {
  const [directory, tag, sourceSha, workflowSha, runId, appId] = process.argv.slice(2)
  if (!directory || !tag || !sourceSha || !workflowSha || !runId || !appId) {
    throw new Error('Expected directory, tag, source commit, workflow commit, run ID, and app ID')
  }
  console.log(JSON.stringify(await verifyLinuxArtifact(directory, { tag, sourceSha, workflowSha, runId, appId })))
}
