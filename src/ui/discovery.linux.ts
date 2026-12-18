import { readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { type DiscoveryRecord, isDiscoveryRecord, protocolVersion } from '../protocol.js'

export function linuxDiscoveryDirectory(home = homedir(), cache = process.env.XDG_CACHE_HOME) {
  return join(
    cache && isAbsolute(cache) ? cache : join(home, '.cache'),
    'onyxia-devtools',
    `v${protocolVersion}`,
  )
}

export function linuxDiscoveryRecords(directory = linuxDiscoveryDirectory()): DiscoveryRecord[] {
  let names: string[]

  try {
    names = readdirSync(directory)
  } catch {
    return []
  }

  return names.flatMap((name) => {
    if (!/^[\da-f-]{36}\.json$/.test(name)) {
      return []
    }

    try {
      const path = join(directory, name)

      if (statSync(path).size > 4096) {
        return []
      }

      const record: unknown = JSON.parse(readFileSync(path, 'utf8'))

      return isDiscoveryRecord(record) && name === `${record.instanceId}.json` ? [record] : []
    } catch {
      return []
    }
  })
}
