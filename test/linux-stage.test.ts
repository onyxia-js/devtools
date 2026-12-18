import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyLinuxStage } from '../scripts/verify-linux-stage.ts'

test('staged Linux release must match release configuration and all artifact checksums', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'devtools-linux-stage-'))
  const expected = { tag: 'v0.1.0-beta.0', sourceSha: 'a'.repeat(40), workflowSha: 'b'.repeat(40), runId: '123', appId: 'dev.onyxia.Devtools.Candidate', updateUrl: 'https://updates.example.test/repo', fingerprint: 'c'.repeat(40) }
  const hash = (value: string) => createHash('sha256').update(value).digest('hex')
  const bundle = 'Onyxia-DevTools-0.1.0-beta.0-linux-x86_64.flatpak'
  const provenance = { tag: expected.tag, sourceSha: expected.sourceSha, workflowSha: expected.workflowSha, buildRunId: expected.runId, flatpakRunId: '124', version: '0.1.0-beta.0', appId: expected.appId, updateUrl: expected.updateUrl, signingFingerprint: expected.fingerprint, bundle, bundleSha256: hash('bundle'), repositorySha256: hash('repo'), publicKeySha256: hash('key'), ostreeCommit: 'd'.repeat(64) }
  const save = (value: unknown) => writeFile(join(directory, 'provenance.json'), JSON.stringify(value))
  try {
    await writeFile(join(directory, bundle), 'bundle')
    await writeFile(join(directory, 'repository.tar.gz'), 'repo')
    await writeFile(join(directory, 'public.gpg'), 'key')
    await save(provenance)
    expect(await verifyLinuxStage(directory, expected)).toEqual({ bundle, ostreeCommit: 'd'.repeat(64) })
    for (const altered of [
      { ...expected, tag: 'v0.1.1' }, { ...expected, sourceSha: 'e'.repeat(40) },
      { ...expected, workflowSha: 'e'.repeat(40) }, { ...expected, runId: '125' },
      { ...expected, appId: 'dev.onyxia.Devtools.Other' }, { ...expected, updateUrl: 'https://other.test/repo' },
      { ...expected, fingerprint: 'e'.repeat(40) },
    ]) await expect(verifyLinuxStage(directory, altered)).rejects.toThrow()
    await save({ ...provenance, appId: 'dev.onyxia.Devtools.Experiment' })
    await expect(verifyLinuxStage(directory, { ...expected, appId: 'dev.onyxia.Devtools.Experiment' })).rejects.toThrow()
    await save({ ...provenance, updateUrl: 'http://updates.example.test/repo' })
    await expect(verifyLinuxStage(directory, { ...expected, updateUrl: 'http://updates.example.test/repo' })).rejects.toThrow()
    await save({ ...provenance, bundle: '../escape.flatpak' })
    await expect(verifyLinuxStage(directory, expected)).rejects.toThrow()
    await save(provenance)
    await writeFile(join(directory, 'repository.tar.gz'), 'changed')
    await expect(verifyLinuxStage(directory, expected)).rejects.toThrow('checksum')
    await writeFile(join(directory, 'repository.tar.gz'), 'repo')
    await rm(join(directory, 'public.gpg'))
    await symlink('/dev/null', join(directory, 'public.gpg'))
    await expect(verifyLinuxStage(directory, expected)).rejects.toThrow('regular')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
