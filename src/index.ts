import { generateCatalog } from './preview/catalog.js'
import { existsSync } from 'node:fs'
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
  /** Project-relative preview globs, replacing conventional discovery. */
  previews?: { include?: readonly string[] }
}

/** A build-time contribution exported as `devtoolsModule` by a configured module. */
export interface DevtoolsModule {
  /** Contribute the standalone development catalog. */
  previews?: true
  /** Omit production-only transformations in the preview host. */
  productionOnly?: boolean
  /** Absolute path or file URL of a module exporting a `devtoolsTabs` array. */
  tabs?: string | URL
  /** Register synchronous Bun hooks for collecting data in the inspected app. */
  setup?(build: Parameters<BunPlugin['setup']>[0], root: string, preview?: boolean): void
}

/**
 * Resolve DevTools modules, register their build hooks, and supply their tabs to the workspace.
 *
 * @featured
 */
export function devtoolsPlugin({
  previews,
  modules = [],
  panels = [],
  instrumentation = [],
  root = process.cwd(),
}: DevtoolsPluginOptions): DevtoolsPlugin {
  let enabled = false
  const projectRoot = resolve(root)
  const require = createRequire(resolve(projectRoot, 'package.json'))
  const panelIds = new Set(panels)
  const hookIds = new Set(instrumentation)
  const entries: string[] = []
  const contributions: DevtoolsModule[] = []

  for (const id of new Set([...modules, ...panels, ...instrumentation])) {
    const { devtoolsModule } = require(id) as { devtoolsModule?: DevtoolsModule }

    if (
      !devtoolsModule ||
      !(devtoolsModule.tabs || devtoolsModule.setup || devtoolsModule.previews)
    ) {
      throw new Error(`DevTools module "${id}" must export devtoolsModule with tabs, setup or previews`)
    }

    if (devtoolsModule.previews && modules.includes(id)) enabled = true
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

  function setup(build: Parameters<BunPlugin['setup']>[0], preview = false) {
    for (const contribution of contributions) {
      if (!preview || !contribution.productionOnly) contribution.setup?.(build, projectRoot, preview)
    }

    if (!entries.length) return
    build.onLoad({ filter: /[/\\]registry\.js$/ }, ({ path }) => {
      if (path === registry) return { contents, loader: 'js' }
    })
  }

  return {
    name: 'onyxia-devtools',
    previewCatalog: enabled ? () => generateCatalog(projectRoot, previews?.include) : undefined,
    setup: (build) => setup(build),
    setupPreview: (build) => setup(build, true),
  }
}

type DevtoolsPlugin = BunPlugin & {
  previewCatalog?: () => ReturnType<typeof generateCatalog>
  setupPreview: BunPlugin['setup']
}

/** Configure the dedicated One development host. */
export function previewPlugins(plugins: BunPlugin[]): BunPlugin[] {
  // One may rebuild the previous graph before the next catalog scan.
  const removed: BunPlugin = {
    name: 'removed-preview',
    setup(build) {
      build.onLoad({ filter: /[.]preview[.]tsx$|preview[.]setup[.]tsx$/ }, ({ path }) => {
        if (!existsSync(path))
          return { contents: 'export default function Removed(){return null}', loader: 'js' }
      })
    },
  }
  return [
    removed,
    ...plugins.map((plugin) =>
      plugin.name === 'onyxia-devtools' && 'setupPreview' in plugin
        ? { name: plugin.name, setup: (plugin as DevtoolsPlugin).setupPreview }
        : plugin,
    ),
  ]
}
