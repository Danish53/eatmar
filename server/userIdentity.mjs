import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const configuredKey = process.env.ASP_MFA_ENCRYPTION_KEY
if (configuredKey && !/^[a-f0-9]{64}$/i.test(configuredKey)) {
  throw new Error('ASP_MFA_ENCRYPTION_KEY must contain 64 hexadecimal characters.')
}
const mfaKey = configuredKey ? Buffer.from(configuredKey, 'hex') : randomBytes(32)

export function sealMfa(bytes) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', mfaKey, iv)
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()])
  return { iv, ciphertext, tag: cipher.getAuthTag() }
}

export function openMfa(secret) {
  if (!secret) return null
  const decipher = createDecipheriv('aes-256-gcm', mfaKey, secret.iv)
  decipher.setAuthTag(secret.tag)
  return Buffer.concat([decipher.update(secret.ciphertext), decipher.final()])
}

export const secretToken = () => randomBytes(32).toString('base64url')
export const digest = (value) => createHash('sha256').update(value).digest('hex')

export function mfaSecret() {
  return sealMfa(randomBytes(20))
}

export function mfaSetupKey(secret) {
  const bits = [...openMfa(secret)].map((byte) => byte.toString(2).padStart(8, '0')).join('')
  return bits.match(/.{5}/g).map((group) => alphabet[parseInt(group, 2)]).join('')
}

export function verifyMfa(bytes, code, lastWindow = -1) {
  if (!bytes || typeof code !== 'string' || !/^\d{6}$/.test(code)) return null
  const current = Math.floor(Date.now() / 30000)
  for (const window of [current, current - 1, current + 1]) {
    if (window <= lastWindow) continue
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(window))
    const mac = createHmac('sha1', bytes).update(counter).digest()
    const offset = mac.at(-1) & 15
    const value = ((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
    if (timingSafeEqual(Buffer.from(value), Buffer.from(code))) return window
  }
  return null
}

export async function hashPassword(password) {
  const salt = randomBytes(16)
  return { salt, hash: await derive(password, salt, 64) }
}

export async function verifyPassword(password, credentials) {
  if (!credentials || typeof password !== 'string' || password.length > 128) return false
  return timingSafeEqual(credentials.hash, await derive(password, credentials.salt, 64))
}

