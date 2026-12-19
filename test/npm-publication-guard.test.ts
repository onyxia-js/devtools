import { expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

test('npm release guard skips only versions recorded from the checked-out commit', async () => {
  const workflow = Bun.YAML.parse(await Bun.file('.github/workflows/release.yml').text()) as {
    jobs: { publish: { steps: { name?: string; run?: string }[] } }
  }
  const script = workflow.jobs.publish.steps.find((step) => step.name === 'Check existing npm publication')?.run
  if (!script) throw new Error('Publication guard not found')
  const root = await mkdtemp(join(tmpdir(), 'devtools-npm-guard-'))
  try {
    const bin = join(root, 'bin')
    const temp = join(root, 'temp')
    const output = join(root, 'output')
    await mkdir(bin)
    await mkdir(temp)
    await writeFile(join(root, 'package.json'), JSON.stringify({ version: '0.1.0-beta.0' }))
    await writeFile(join(bin, 'npm'), '#!/bin/sh\nif [ "$MOCK_NPM_FAIL" = 1 ]; then exit 1; fi\ncase "$3" in versions) printf "%s" "$MOCK_VERSIONS";; gitHead) printf "%s" "$MOCK_PUBLISHED_HEAD";; *) exit 2;; esac\n')
    await writeFile(join(bin, 'git'), '#!/bin/sh\nprintf "%s\\n" "$MOCK_HEAD"\n')
    await chmod(join(bin, 'npm'), 0o755)
    await chmod(join(bin, 'git'), 0o755)
    const head = 'a'.repeat(40)
    const run = async (overrides: Record<string, string> = {}) => {
      await writeFile(output, '')
      const process = Bun.spawn(['bash', '-e', '-o', 'pipefail', '-c', script], {
        cwd: root,
        env: { ...Bun.env, PATH: `${bin}${delimiter}${Bun.env.PATH}`, RUNNER_TEMP: temp, GITHUB_OUTPUT: output,
          MOCK_HEAD: head, MOCK_PUBLISHED_HEAD: JSON.stringify(head), MOCK_VERSIONS: JSON.stringify(['0.1.0-beta.0']), MOCK_NPM_FAIL: '0', ...overrides },
        stdout: 'pipe', stderr: 'pipe',
      })
      return { code: await process.exited, output: await readFile(output, 'utf8') }
    }
    expect(await run()).toEqual({ code: 0, output: 'already_published=true\nbeta_tag=latest\n' })
    expect(await run({ MOCK_VERSIONS: JSON.stringify(['0.0.0-stage']) })).toEqual({ code: 0, output: 'already_published=false\nbeta_tag=latest\n' })
    expect(await run({ MOCK_VERSIONS: JSON.stringify(['0.0.1', '0.1.0-beta.1']) })).toEqual({
      code: 0, output: 'already_published=false\nbeta_tag=beta\n',
    })
    expect((await run({ MOCK_PUBLISHED_HEAD: JSON.stringify('b'.repeat(40)) })).code).not.toBe(0)
    expect((await run({ MOCK_PUBLISHED_HEAD: 'null' })).code).not.toBe(0)
    expect((await run({ MOCK_VERSIONS: '{bad json' })).code).not.toBe(0)
    expect((await run({ MOCK_NPM_FAIL: '1' })).code).not.toBe(0)
    await writeFile(join(root, 'package.json'), JSON.stringify({ version: '0.1.0' }))
    expect(await run()).toEqual({ code: 0, output: 'already_published=false\n' })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
