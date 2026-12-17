import type { DevtoolsTab } from '../ui/contributions.js'
import { sessions } from '../workspace/demo.js'
import { LiveInspector } from './LiveInspector.js'
import { PreviewStyles } from './PreviewStyles.js'

export const devtoolsTabs: readonly DevtoolsTab[] = [
  {
    id: 'styles',
    label: 'Styles',
    icon: 'styles',
    Panel: (props) =>
      props.mode === 'live' ? (
        <LiveInspector {...props} />
      ) : (
        <PreviewStyles session={sessions.find(({ id }) => id === props.sessionId) ?? sessions[0]} />
      ),
  },
]
