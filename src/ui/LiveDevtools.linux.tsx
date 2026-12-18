import { LiveDevtools } from './LiveViewer.js'
import { useLiveConnection } from './live-connection.linux.js'

export default function LinuxDevtools() {
  return <LiveDevtools useConnection={useLiveConnection} supportsKeepOnTop={false} />
}
