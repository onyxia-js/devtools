import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devtoolsPlugin } from '@onyxia-js/devtools'
import { preview } from '@onyxia-js/devtools/preview'

test('static catalog, lazy evaluation, stable names, external includes and production exclusion', async () => {
  const root = await mkdtemp(join(import.meta.dir, '.catalog-'))
  try {
    const app = join(root, 'app')
    await mkdir(app)
    const file = join(root, 'Avatar.preview.tsx')
    const source = `throw Error('fixture sentinel')
 export function LongName(){return null}
 export const Primary=()=>null, Count=2
 export type Internal={}
 export function helper(){}
 export default function Default(){}`
    await writeFile(file, source)
    const modules = ['@onyxia-js/devtools/preview']
    expect(devtoolsPlugin({ root }).previewCatalog).toBeUndefined()
    const plugin = devtoolsPlugin({
      root: app,
      modules,
      previews: { include: ['../*.preview.tsx', '../Avatar.preview.tsx'] },
    })
    const scan = plugin.previewCatalog!
    const catalog = scan()
    expect(catalog.contents).toContain('Long Name')
    expect(catalog.sources.size).toBe(1)
    const entry = join(app, 'catalog.js')
    await writeFile(entry, catalog.contents)
    const { previews } = await import(entry)
    expect(previews.map((p: { id: string }) => p.id)).toEqual([
      '../Avatar#LongName',
      '../Avatar#Primary',
    ])
    await expect(previews[0].load()).rejects.toThrow('fixture sentinel')
    const main = join(app, 'main.ts')
    await writeFile(main, 'export const app = true')
    const output = await Bun.build({
      entrypoints: [main],
      plugins: [plugin],
      define: { 'process.env.NODE_ENV': '"production"' },
      splitting: true,
    })
    expect(output.success).toBe(true)
    expect(output.outputs).toHaveLength(1)
    expect(await output.outputs[0].text()).not.toContain('fixture sentinel')
    await rename(file, join(root, 'Other.preview.tsx'))
    expect(scan().contents).toContain('../Other#Primary')
    await rm(join(root, 'Other.preview.tsx'))
    expect(scan().sources.size).toBe(0)
    await writeFile(join(app, 'preview.setup.tsx'), 'export default function Setup(){}')
    await writeFile(join(app, 'New.preview.tsx'), source)
    const conventional = devtoolsPlugin({ root: app, modules }).previewCatalog!()
    expect(conventional.contents).toContain('preview.setup.tsx')
    expect(conventional.contents).toContain('New#Primary')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('helper keeps callbacks and defaults local', () => {
  const onClick = () => 42
  const Button = ({ label }: { label: string; onClick: () => number }) => label
  const Primary = preview(Button)({ label: 'Save', onClick })
  expect(Primary().props.onClick).toBe(onClick)
  expect(Primary.preview.Component).toBe(Button)
})
