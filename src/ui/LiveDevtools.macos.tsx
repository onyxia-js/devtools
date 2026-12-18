import { LiveDevtools } from './LiveViewer.js'
import { useLiveConnection } from './live-connection.macos.js'

export default function MacOSDevtools() {
  return <LiveDevtools useConnection={useLiveConnection} supportsKeepOnTop />
}
