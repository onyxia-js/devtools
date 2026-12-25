import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devtoolsPlugin, previewPlugins } from '@onyxia-js/devtools'
import { productionTweaks } from 'onyxia/tweaks/bun'

test.each(['modules', 'panels', 'instrumentation'] as const)(
  'Styles registration through %s includes only the requested capabilities',
  async (mode) => {
    const root = await mkdtemp(join(import.meta.dir, '.devtools-plugin-'))

    try {
      const registry = new URL('../dist/ui/registry.js', import.meta.url)
      const entry = join(root, 'app.ts')
      const css = join(root, 'styled-system', 'css.ts')

      await mkdir(join(root, 'styled-system'))
      await writeFile(css, 'export const css = (value: string) => value')
      await writeFile(
        entry,
        `
      import { tabs } from ${JSON.stringify(registry.pathname)};
      import { css } from './styled-system/css';
      export const ids = tabs.map(({ id }) => id);
      export const className = css('example');
    `,
      )

      const build = await Bun.build({
        entrypoints: [entry],
        outdir: join(root, 'out'),
        packages: 'external',
        define: { 'process.env.NODE_ENV': JSON.stringify('development') },
        plugins: [
          devtoolsPlugin({
            [mode]: ['@onyxia-js/devtools/styles'],
            root: import.meta.dir,
          }),
        ],
      })

      expect(build.success).toBe(true)

      const output = await build.outputs[0].text()

      expect(output.includes('id: "styles"')).toBe(mode !== 'instrumentation')
      expect(output).not.toContain('id: "tweaks"')
      expect(output.includes('__onyxiaRecordStyle(css(')).toBe(mode !== 'panels')

      const plugin = devtoolsPlugin({
        [mode]: ['@onyxia-js/devtools/styles'],
        root: import.meta.dir,
      })
      const config = { entrypoints: [entry], packages: 'external' as const }
      const define = { 'process.env.NODE_ENV': JSON.stringify('production') }
      const production = await Bun.build({ ...config, define, plugins: [plugin] })
      const productionOutput = await production.outputs[0].text()

      expect(productionOutput.includes('id: "styles"')).toBe(mode !== 'instrumentation')
      expect(productionOutput).not.toContain('@onyxia-js/devtools/bridge')
      expect(productionOutput).not.toContain('recordDevtoolsStyle')

      const unspecified = await Bun.build({ ...config, plugins: [plugin] })
      expect(await unspecified.outputs[0].text()).not.toContain('recordDevtoolsStyle')

      const preview = await Bun.build({ ...config, plugins: previewPlugins([plugin]) })
      expect((await preview.outputs[0].text()).includes('__onyxiaRecordStyle(css(')).toBe(
        mode !== 'panels',
      )

      // One exposes the mode to its compiler, but omits it from the plugin builder.
      const oneAdapter = {
        name: plugin.name,
        setup(build: Parameters<typeof plugin.setup>[0]) {
          return plugin.setup({ ...build, config: { ...build.config, entrypoints: [], define: undefined } })
        },
      }
      const oneProduction = await Bun.build({ ...config, define, plugins: [oneAdapter] })
      const oneOutput = await oneProduction.outputs[0].text()
      expect(oneOutput).not.toContain('@onyxia-js/devtools/bridge')
      expect(oneOutput).not.toContain('recordDevtoolsStyle')

      const oneDevelopment = await Bun.build({
        ...config,
        define: { 'process.env.NODE_ENV': JSON.stringify('development') },
        plugins: [oneAdapter],
      })
      expect((await oneDevelopment.outputs[0].text()).includes('recordDevtoolsStyle')).toBe(
        mode !== 'panels',
      )
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  },
)

test.each([
  ['Workspace', () => devtoolsPlugin({ modules: ['@onyxia-js/devtools/workspace'] })],
  ['Standalone', productionTweaks],
])(
  '%s plugin uses tweak defaults in production and keeps live tweaks in development',
  async (_, createPlugin) => {
    const root = await mkdtemp(join(import.meta.dir, '.production-tweaks-'))

    try {
      const entry = join(root, 'app.ts')

      await writeFile(
        entry,
        `
      import { createTweakStore, useTweak as tweak } from 'onyxia/tweaks';
      import * as tweaks from 'onyxia/tweaks';
      let evaluations = 0;
      export const defaults = [tweak(++evaluations), tweaks.useTweak(false), tweak('blue')];
      export const count = evaluations;
      export const entries = createTweakStore().entries();
    `,
      )

      const plugin = createPlugin()

      const build = await Bun.build({
        entrypoints: [entry],
        outdir: join(root, 'out'),
        packages: 'external',
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        plugins: [plugin],
      })

      const bundle = await import(join(root, 'out', 'app.js'))

      expect(build.success).toBe(true)
      expect(bundle.defaults).toEqual([1, false, 'blue'])
      expect(bundle.count).toBe(1)
      expect(bundle.entries).toEqual([])
      expect(await build.outputs[0].text()).not.toContain('useSyncExternalStore(')

      const development = await Bun.build({
        entrypoints: [entry],
        packages: 'external',
        define: { 'process.env.NODE_ENV': JSON.stringify('development') },
        plugins: [plugin],
      })

      expect(await development.outputs[0].text()).toContain('useSyncExternalStore(')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  },
)

test('a hook-only module works without a viewer and cannot be used as a panel', async () => {
  const root = await mkdtemp(join(import.meta.dir, '.devtools-hook-'))

  try {
    const hook = join(root, 'hook.ts')

    await writeFile(hook, 'export const devtoolsModule = { setup() {} }')
    expect(() => devtoolsPlugin({ instrumentation: [hook] })).not.toThrow()
    expect(() => devtoolsPlugin({ panels: [hook] })).toThrow('has no tabs')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
