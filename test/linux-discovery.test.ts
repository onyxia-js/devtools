import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { linuxDiscoveryDirectory, linuxDiscoveryRecords } from '../src/ui/discovery.linux.ts'
import { protocolVersion } from '../src/protocol.ts'

test('Linux discovery uses the user cache and accepts only valid matching records', () => {
  expect(linuxDiscoveryDirectory('/home/test', '/tmp/custom')).toBe(
    `/tmp/custom/onyxia-devtools/v${protocolVersion}`,
  )

  expect(linuxDiscoveryDirectory('/home/test', 'relative')).toBe(
    `/home/test/.cache/onyxia-devtools/v${protocolVersion}`,
  )

  const directory = mkdtempSync(join(tmpdir(), 'devtools-discovery-'))

  try {
    const instanceId = crypto.randomUUID()
    const record = {
      v: protocolVersion,
      instanceId,
      project: 'Example',
      endpoint: 'ws://127.0.0.1:1234',
      panelGrant: 'a'.repeat(64),
    }

    writeFileSync(join(directory, `${instanceId}.json`), JSON.stringify(record))
    writeFileSync(join(directory, `${crypto.randomUUID()}.json`), JSON.stringify(record))
    writeFileSync(join(directory, `${crypto.randomUUID()}.json`), 'x'.repeat(4097))
    expect(linuxDiscoveryRecords(directory)).toEqual([record])
    expect(linuxDiscoveryRecords(join(directory, 'missing'))).toEqual([])
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
