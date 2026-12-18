import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyMacArtifact } from '../scripts/verify-macos-artifact.ts'

test('macOS release artifact must match its tag, source, run and checksums', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'devtools-release-'))
  const expected = {
    tag: 'v0.1.0-beta.0',
    sourceSha: 'a'.repeat(40),
    workflowSha: 'b'.repeat(40),
    runId: '123',
    bundleId: 'dev.onyxia.Devtools.Candidate',
    feedUrl: 'https://example.test/updates/appcast.xml',
    publicKey: Buffer.alloc(32).toString('base64'),
  }

  const image = 'Onyxia DevTools-0.1.0-17.dmg'
  const digest = (content: string) => createHash('sha256').update(content).digest('hex')
  const provenance = {
    ...expected,
    buildRunId: expected.runId,
    buildNumber: '17',
    version: '0.1.0-beta.0',
    sparklePublicKey: expected.publicKey,
    image,
    imageSha256: digest('image'),
    appcastSha256: digest('feed'),
  }

  try {
    await writeFile(join(directory, image), 'image')
    await writeFile(join(directory, 'appcast.xml'), 'feed')
    await writeFile(join(directory, 'provenance.json'), JSON.stringify(provenance))
    expect(await verifyMacArtifact(directory, expected)).toEqual({ image })
    await expect(
      verifyMacArtifact(directory, { ...expected, sourceSha: 'c'.repeat(40) }),
    ).rejects.toThrow()

    await expect(
      verifyMacArtifact(directory, { ...expected, workflowSha: 'c'.repeat(40) }),
    ).rejects.toThrow()

    await expect(verifyMacArtifact(directory, { ...expected, runId: '124' })).rejects.toThrow()
    await expect(
      verifyMacArtifact(directory, { ...expected, bundleId: 'dev.onyxia.Devtools.Other' }),
    ).rejects.toThrow()
    await expect(
      verifyMacArtifact(directory, { ...expected, feedUrl: 'https://other.test/appcast.xml' }),
    ).rejects.toThrow()
    await expect(
      verifyMacArtifact(directory, { ...expected, publicKey: Buffer.alloc(32, 1).toString('base64') }),
    ).rejects.toThrow()
    await writeFile(join(directory, 'appcast.xml'), 'changed')
    await expect(verifyMacArtifact(directory, expected)).rejects.toThrow('checksum')
    await writeFile(join(directory, 'appcast.xml'), 'feed')
    await writeFile(
      join(directory, 'provenance.json'),
      JSON.stringify({ ...provenance, image: '../escape.dmg' }),
    )

    await expect(verifyMacArtifact(directory, expected)).rejects.toThrow('Invalid provenance')
    await writeFile(join(directory, 'provenance.json'), JSON.stringify(provenance))
    await writeFile(join(directory, 'extra.dmg'), 'extra')
    await expect(verifyMacArtifact(directory, expected)).rejects.toThrow('exactly')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
