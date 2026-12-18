import { createPublicKey, randomBytes, verify } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Ask Sparkle to sign a challenge and verify it with the public key embedded in the app. */
export async function verifySparkleKey(publicKey: string, privateKeyFile: string, signer: string) {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(publicKey)) throw new Error('Invalid Sparkle public key')
  const rawKey = Buffer.from(publicKey, 'base64')
  if (rawKey.length !== 32 || rawKey.toString('base64') !== publicKey) {
    throw new Error('Invalid Sparkle public key')
  }
  const key = createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), rawKey]),
    format: 'der',
    type: 'spki',
  })
  const directory = await mkdtemp(join(tmpdir(), 'onyxia-sparkle-key-'))
  try {
    const challenge = randomBytes(32)
    const path = join(directory, 'challenge')
    await writeFile(path, challenge)
    const signerProcess = Bun.spawn([signer, '--ed-key-file', privateKeyFile, '-p', path], {
      stdout: 'pipe',
      stderr: 'ignore',
      stdin: 'ignore',
    })
    const result = (await new Response(signerProcess.stdout).text()).trim()
    if ((await signerProcess.exited) !== 0 || !/^[A-Za-z0-9+/]{86}==$/.test(result)) {
      throw new Error('Sparkle could not sign the verification challenge')
    }
    const signature = Buffer.from(result, 'base64')
    if (
      signature.length !== 64 ||
      signature.toString('base64') !== result ||
      !verify(null, challenge, key, signature)
    ) {
      throw new Error('Sparkle public and private keys do not match')
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
