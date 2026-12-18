import type { DevtoolsModule } from '../index.js'
import { productionTweaks } from 'onyxia/tweaks/bun'

/** Contributes the Actions, Tweaks, Logs, and Sessions panels to DevTools. */
export const devtoolsModule: DevtoolsModule = {
  productionOnly: true,
  setup: productionTweaks().setup,
  tabs: new URL('./tabs.js', import.meta.url),
}
