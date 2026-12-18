import { linuxDiscoveryRecords } from './discovery.linux.js'
import { useLiveConnection as useConnection } from './live-client.js'

export function useLiveConnection() {
  return useConnection(linuxDiscoveryRecords)
}
