import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BunPlugin } from 'bun'

/** Configure DevTools contributions in a Bun or One build. */
export interface DevtoolsPluginOptions {
  /** Register both panels and instrumentation from these modules. */
  modules?: readonly string[]
  /** Register only the contributed tabs, in order after combined modules. */
  panels?: readonly string[]
  /** Install only the build hooks in the inspected app. */
  instrumentation?: readonly string[]
  /** Directory used to resolve module specifiers. Defaults to the working directory. */
  root?: string
}

/** A build-time contribution exported as `devtoolsModule` by a configured module. */
export interface DevtoolsModule {
  /** Absolute path or file URL of a module exporting a `devtoolsTabs` array. */
  tabs?: string | URL
  /** Register synchronous Bun hooks for collecting data in the inspected app. */
  setup?(build: Parameters<BunPlugin['setup']>[0], root: string): void
}

/**
 * Resolve DevTools modules, register their build hooks, and supply their tabs to the workspace.
 *
 * @featured
 */
export function devtoolsPlugin({
  modules = [],
  panels = [],
  instrumentation = [],
  root = process.cwd(),
}: DevtoolsPluginOptions): BunPlugin {
  const projectRoot = resolve(root)
  const require = createRequire(resolve(projectRoot, 'package.json'))
  const panelIds = new Set(panels)
  const hookIds = new Set(instrumentation)
  const entries: string[] = []
  const contributions: DevtoolsModule[] = []

  for (const id of new Set([...modules, ...panels, ...instrumentation])) {
    const { devtoolsModule } = require(id) as { devtoolsModule?: DevtoolsModule }

    if (!devtoolsModule || !(devtoolsModule.tabs || devtoolsModule.setup)) {
      throw new Error(`DevTools module "${id}" must export devtoolsModule with tabs or setup`)
    }

    const { tabs, setup } = devtoolsModule

    if (panelIds.has(id) && !tabs) {
      throw new Error(`DevTools module "${id}" has no tabs`)
    }

    if (hookIds.has(id) && !setup) {
      throw new Error(`DevTools module "${id}" has no setup`)
    }

    if (tabs && (modules.includes(id) || panelIds.has(id))) {
      entries.push(tabs instanceof URL ? fileURLToPath(tabs) : tabs)
    }

    if (setup && (modules.includes(id) || hookIds.has(id))) {
      contributions.push(devtoolsModule)
    }
  }

  const contents =
    entries
      .map(
        (entry, index) => `import { devtoolsTabs as tabs${index} } from ${JSON.stringify(entry)}`,
      )
      .join('\n') +
    `\nexport const tabs = [${entries.map((_, index) => `...tabs${index}`).join(', ')}]\n`

  const registry = fileURLToPath(new URL('./ui/registry.js', import.meta.url))

  return {
    name: 'onyxia-devtools',
    setup(build) {
      for (const contribution of contributions) {
        contribution.setup?.(build, projectRoot)
      }

      if (!entries.length) {
        return
      }

      build.onLoad({ filter: /[/\\]registry\.js$/ }, ({ path }) => {
        if (path === registry) {
          return { contents, loader: 'js' }
        }
      })
    },
  }
}
