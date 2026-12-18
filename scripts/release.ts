import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const changelog = 'CHANGELOG.md'
const overridePath = '.changelog/version'
const packageJson = JSON.parse(readFileSync('package.json', 'utf8'))
const currentVersion = String(packageJson.version)

function readOptional(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return ''
    }

    throw error
  }
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
}

function nextVersion(): string {
  const override = readOptional(overridePath).trim()

  if (override) {
    if (
      !/^\d+\.\d+\.\d+(?:-[\da-zA-Z-]+(?:\.[\da-zA-Z-]+)*)?$/.test(override) ||
      !Bun.semver.satisfies(override, override) ||
      Bun.semver.order(override, currentVersion) <= 0
    ) {
      throw new Error(`Expected a version greater than ${currentVersion} in ${overridePath}`)
    }

    return override
  }

  const beta = /^(\d+\.\d+\.\d+)-beta\.(\d+)$/.exec(currentVersion)

  if (beta) {
    return `${beta[1]}-beta.${Number(beta[2]) + 1}`
  }

  if (currentVersion.includes('-')) {
    throw new Error(`Set ${overridePath} to choose the next version after ${currentVersion}`)
  }

  const [major, minor, patch] = currentVersion.split('.').map(Number)
  const commits = git('log', '--format=%B', `v${currentVersion}..HEAD`)

  if (/^\w+(?:\([^\n]+\))?!:|^BREAKING[ -]CHANGE:/m.test(commits)) {
    return `${major + 1}.0.0`
  }

  if (/^feat(?:\([^\n]+\))?:/m.test(commits)) {
    return `${major}.${minor + 1}.0`
  }

  return `${major}.${minor}.${patch + 1}`
}

function readEntry(path: string) {
  const source = readFileSync(path, 'utf8').trim()
  const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)

  if (!frontmatter) {
    throw new Error(`${path} must start with hype frontmatter`)
  }

  let hype: unknown

  try {
    const metadata = Bun.YAML.parse(frontmatter[1]) as {
      hype?: unknown
    } | null

    hype = metadata?.hype
  } catch (error) {
    throw new Error(`${path} has invalid YAML frontmatter`, { cause: error })
  }

  if (typeof hype !== 'number' || !Number.isFinite(hype) || hype < 0 || hype > 100) {
    throw new Error(`${path} must set hype to a number from 0 to 100`)
  }

  const note = source.slice(frontmatter[0].length).trim()

  if (!note.startsWith('### ')) {
    throw new Error(`${path} must start its note with a level-three heading`)
  }

  return { hype, note }
}

const history = readOptional(changelog)
const command = process.argv[2]

if (command === 'prepare') {
  const entries = readdirSync('.changelog', { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => `.changelog/${entry.name}`)
    .sort()

  if (entries.length > 0) {
    const version = nextVersion()
    const notes = entries
      .map(readEntry)
      .sort((a, b) => b.hype - a.hype)
      .map(({ note }) => note)
      .join('\n\n')

    const date = new Date().toISOString().slice(0, 10)
    const previousEntries = history.replace(/^# Changelog\s*/, '').trimEnd()
    const release = `## ${version} (${date})\n\n${notes}\n`
    const previous = previousEntries ? `\n${previousEntries}\n` : ''

    packageJson.version = version
    writeFileSync('package.json', `${JSON.stringify(packageJson, null, 2)}\n`)
    writeFileSync(changelog, `# Changelog\n\n${release}${previous}`)
    for (const path of entries) {
      rmSync(path)
    }

    rmSync(overridePath, { force: true })
    console.log(version)
  }
} else if (command === 'notes') {
  const [, latestVersion, firstRelease] = history.split(/^## (\S+) \(\d{4}-\d{2}-\d{2}\)\n/m)

  if (latestVersion === currentVersion && firstRelease) {
    console.log(firstRelease.trim())
  }
} else {
  throw new Error('Usage: bun scripts/release.ts <prepare|notes>')
}
