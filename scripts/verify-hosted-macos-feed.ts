import { createHash, createPublicKey, verify } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const maxFeedBytes = 2_000_000
const parser = fileURLToPath(new URL('./read-sparkle-appcast.py', import.meta.url))

function httpsUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || /\s/.test(value)) {
    throw new Error('Expected an HTTPS URL without credentials or fragments')
  }
  return url
}

async function get(url: string, fetcher: typeof fetch) {
  let current = httpsUrl(url)
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await fetcher(current.href, { redirect: 'manual', signal: AbortSignal.timeout(180_000) })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location || redirects === 5) throw new Error('Invalid or excessive redirect')
      current = httpsUrl(new URL(location, current).href)
      continue
    }
    if (!response.ok || !response.body) throw new Error(`Download failed with HTTP ${response.status}`)
    return response
  }
  throw new Error('Excessive redirects')
}

async function parseAppcast(data: Uint8Array, url: string, buildNumber: string, size: number) {
  const child = Bun.spawn(['python3', parser, url, buildNumber, String(size)], {
    stdin: 'pipe', stdout: 'pipe', stderr: 'ignore',
  })
  child.stdin.write(data)
  child.stdin.end()
  const output = await new Response(child.stdout).text()
  if ((await child.exited) !== 0) throw new Error('Appcast does not contain the expected signed release')
  const parsed: unknown = JSON.parse(output)
  if (!parsed || typeof parsed !== 'object' || !('signature' in parsed) || typeof parsed.signature !== 'string') {
    throw new Error('Invalid appcast parser output')
  }
  return parsed.signature
}

export async function verifyHostedMacFeed(directory: string, feedUrl: string, publicKey: string, fetcher: typeof fetch = fetch) {
  const feed = httpsUrl(feedUrl)
  if (!feed.pathname.endsWith('/appcast.xml') || feed.search) throw new Error('Invalid appcast URL')
  if (!/^[A-Za-z0-9+/]{43}=$/.test(publicKey)) throw new Error('Invalid Sparkle public key')
  const rawKey = Buffer.from(publicKey, 'base64')
  if (rawKey.length !== 32 || rawKey.toString('base64') !== publicKey) throw new Error('Invalid Sparkle public key')
  const record: unknown = JSON.parse(await readFile(join(directory, 'provenance.json'), 'utf8'))
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Invalid provenance')
  const { image, imageSha256, buildNumber } = record as Record<string, unknown>
  if (typeof image !== 'string' || image !== basename(image) || !/^[A-Za-z0-9][A-Za-z0-9 ._-]*\.dmg$/.test(image) ||
      typeof imageSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(imageSha256) ||
      typeof buildNumber !== 'string' || !/^[1-9]\d*$/.test(buildNumber)) throw new Error('Invalid provenance fields')
  const imagePath = join(directory, image)
  const imageStat = await lstat(imagePath)
  if (!imageStat.isFile()) throw new Error('Image must be a regular file')
  const imageUrl = new URL(encodeURIComponent(image), new URL('.', feed)).href
  const stagedFeed = await readFile(join(directory, 'appcast.xml'))
  if (stagedFeed.length > maxFeedBytes) throw new Error('Appcast is too large')
  const stagedSignature = await parseAppcast(stagedFeed, imageUrl, buildNumber, imageStat.size)
  const response = await get(feed.href, fetcher)
  const chunks: Uint8Array[] = []
  let length = 0
  for await (const chunk of response.body!) {
    length += chunk.length
    if (length > maxFeedBytes) throw new Error('Hosted appcast is too large')
    chunks.push(chunk)
  }
  const hostedSignature = await parseAppcast(Buffer.concat(chunks), imageUrl, buildNumber, imageStat.size)
  if (stagedSignature !== hostedSignature || !/^[A-Za-z0-9+/]{86}==$/.test(hostedSignature)) {
    throw new Error('Hosted appcast signature does not match the staged release')
  }
  const signature = Buffer.from(hostedSignature, 'base64')
  if (signature.length !== 64 || signature.toString('base64') !== hostedSignature) throw new Error('Invalid Sparkle signature')
  const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), rawKey]), format: 'der', type: 'spki' })
  const imageBytes = await readFile(imagePath)
  if (createHash('sha256').update(imageBytes).digest('hex') !== imageSha256 || !verify(null, imageBytes, key, signature)) {
    throw new Error('Staged image or Sparkle signature is invalid')
  }
  const downloaded = await get(imageUrl, fetcher)
  const hash = createHash('sha256')
  let downloadedSize = 0
  for await (const chunk of downloaded.body!) {
    downloadedSize += chunk.length
    if (downloadedSize > imageStat.size) throw new Error('Hosted image is larger than the staged image')
    hash.update(chunk)
  }
  if (downloadedSize !== imageStat.size || hash.digest('hex') !== imageSha256) throw new Error('Hosted image does not match the staged image')
}

if (import.meta.main) {
  const [directory, feedUrl, publicKey] = process.argv.slice(2)
  if (!directory || !feedUrl || !publicKey) throw new Error('Expected artifact directory, feed URL, and public key')
  await verifyHostedMacFeed(directory, feedUrl, publicKey)
  console.log('Hosted Sparkle feed and download match the staged release')
}
