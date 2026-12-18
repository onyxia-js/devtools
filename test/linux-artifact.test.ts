import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyLinuxArtifact } from '../scripts/verify-linux-artifact.ts'

test('Linux release artifact must match its source, identity, run, and bundle checksum', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'devtools-linux-release-'))
  const expected = { tag: 'v0.1.0-beta.0', sourceSha: 'a'.repeat(40), workflowSha: 'b'.repeat(40), runId: '123', appId: 'dev.onyxia.Devtools.Candidate' }
  const bundle = 'onyxia-devtools-experiment.flatpak'
  const provenance = {
    sourceSha: expected.sourceSha, workflowSha: expected.workflowSha, buildRunId: expected.runId,
    sourceRunId: '124', version: '0.1.0-beta.0', appId: expected.appId, bundle,
    sha256: createHash('sha256').update('bundle').digest('hex'),
    appBuild: { sourceSha: expected.sourceSha, workflowSha: 'c'.repeat(40), buildRunId: '124', runtimeRunId: '125', sha256: 'd'.repeat(64) },
  }
  const save = (value: unknown) => writeFile(join(directory, 'flatpak-provenance.json'), JSON.stringify(value))
  try {
    await writeFile(join(directory, bundle), 'bundle')
    await save(provenance)
    expect((await verifyLinuxArtifact(directory, expected)).runtimeRunId).toBe('125')
    for (const altered of [
      { ...expected, tag: 'v0.1.1' }, { ...expected, sourceSha: 'e'.repeat(40) },
      { ...expected, workflowSha: 'e'.repeat(40) }, { ...expected, runId: '126' },
      { ...expected, appId: 'dev.onyxia.Devtools.Other' },
    ]) await expect(verifyLinuxArtifact(directory, altered)).rejects.toThrow()
    await save({ ...provenance, appId: 'dev.onyxia.Devtools.Experiment' })
    await expect(verifyLinuxArtifact(directory, { ...expected, appId: 'dev.onyxia.Devtools.Experiment' })).rejects.toThrow()
    await save({ ...provenance, appBuild: { ...provenance.appBuild, sourceSha: 'e'.repeat(40) } })
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow()
    await save({ ...provenance, appBuild: { ...provenance.appBuild, buildRunId: '999' } })
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow()
    await save({ ...provenance, bundle: '../escape.flatpak' })
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow()
    await save({ ...provenance, appBuild: null })
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow('pinned app')
    await save(provenance)
    await writeFile(join(directory, bundle), 'changed')
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow('checksum')
    await rm(join(directory, bundle))
    await symlink('/dev/null', join(directory, bundle))
    await expect(verifyLinuxArtifact(directory, expected)).rejects.toThrow('regular')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
