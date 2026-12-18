import { FileManager } from 'one/macos/Foundation'
import { type DiscoveryRecord, isDiscoveryRecord, protocolVersion } from '../protocol.js'
import { useLiveConnection as useConnection } from './live-client.js'

function discoveryRecords(): DiscoveryRecord[] {
  const files = FileManager.default
  const home = decodeURIComponent(new URL(files.homeDirectoryForCurrentUser).pathname)

  const path = `${home.replace(/\/$/, '')}/Library/Caches/onyxia-devtools/v${protocolVersion}`

  if (!files.fileExistsAtPath(path)) {
    return []
  }

  return files.contentsOfDirectoryAtPath(path).flatMap((name) => {
    if (!/^[\da-f-]{36}\.json$/.test(name)) {
      return []
    }

    try {
      const bytes = files.contents(`${path}/${name}`)

      if (!bytes || bytes.byteLength > 4096) {
        return []
      }

      const record: unknown = JSON.parse(new TextDecoder().decode(bytes))

      if (isDiscoveryRecord(record) && name === `${record.instanceId}.json`) {
        return [record]
      }
    } catch {}

    return []
  })
}

export type { LiveSession } from './live-client.js'

export function useLiveConnection() {
  return useConnection(discoveryRecords)
}
