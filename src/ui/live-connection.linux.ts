import { File, FileQueryInfoFlags } from 'one/linux/Gio'
import { get_home_dir, getenv } from 'one/linux/GLib'
import { type DiscoveryRecord, isDiscoveryRecord, protocolVersion } from '../protocol.js'
import { useLiveConnection as useConnection } from './live-client.js'
import { linuxCachePath } from './linux-cache-path.js'

function linuxDiscoveryRecords(): DiscoveryRecord[] {
  const base = linuxCachePath(get_home_dir(), getenv('XDG_CACHE_HOME'), getenv('FLATPAK_ID'), getenv('HOST_XDG_CACHE_HOME'))
  const directory = File.new_for_path(`${base.replace(/\/$/, '')}/onyxia-devtools/v${protocolVersion}`)
  const records: DiscoveryRecord[] = []

  try {
    const entries = directory.enumerate_children('standard::name,standard::size', FileQueryInfoFlags.NONE, null)
    for (let entry = entries.next_file(null); entry; entry = entries.next_file(null)) {
      const name = entry.get_name()
      if (!/^[\da-f-]{36}\.json$/.test(name) || entry.get_size() > 4096) continue
      try {
        const [ok, bytes] = directory.get_child(name).load_contents(null)
        if (!ok || bytes.byteLength > 4096) continue
        const record: unknown = JSON.parse(new TextDecoder().decode(bytes))
        if (isDiscoveryRecord(record) && name === `${record.instanceId}.json`) records.push(record)
      } catch {}
    }
    entries.close(null)
  } catch {}
  return records
}

export function useLiveConnection() {
  return useConnection(linuxDiscoveryRecords)
}
