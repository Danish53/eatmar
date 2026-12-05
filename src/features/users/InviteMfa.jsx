import { useEffect, useState } from 'react'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function createDemoMfaKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const bits = Array.from(bytes, byte => byte.toString(2).padStart(8, '0')).join('')
  return bits.match(/.{5}/g).map(part => alphabet[parseInt(part, 2)]).join('')
}

export async function verifyDemoMfa(key, input, now = Date.now()) {
  if (!/^\d{6}$/.test(input)) return false
  const bits = [...key].map(char => alphabet.indexOf(char).toString(2).padStart(5, '0')).join('')
  const bytes = Uint8Array.from(bits.match(/.{8}/g), part => parseInt(part, 2))
  const signingKey = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const counter = Math.floor(now / 30_000)
  for (const offset of [0, -1, 1]) {
    const data = new ArrayBuffer(8)
    new DataView(data).setBigUint64(0, BigInt(counter + offset))
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC', signingKey, data))
    const start = digest.at(-1) & 15
    const number = (new DataView(digest.buffer).getUint32(start) & 0x7fffffff) % 1_000_000
    if (String(number).padStart(6, '0') === input) return true
  }
  return false
}

export function validInvitePassword(value, minLength = 8) {
  return value.length >= minLength && /[A-Z]/.test(value) && /\d/.test(value)
}

export function PasswordStrength({ password, minLength = 8 }) {
  const score = Number(password.length >= minLength) + Number(/[A-Z]/.test(password)) + Number(/\d/.test(password))
  return <div><meter min="0" max="3" value={score} aria-label="Password strength" />
    <p className="tenant-muted">Use at least {minLength} characters, one uppercase letter and one number.</p></div>
}

export function InviteMfa({ setupKey, email }) {
  const [qr, setQr] = useState('')
  useEffect(() => {
    let cancelled = false
    const uri = 'otpauth://totp/' + encodeURIComponent('Atmar:' + email) + '?' + new URLSearchParams({ secret: setupKey, issuer: 'Atmar' })
    import('qrcode').then(module => module.default.toDataURL(uri, { width: 180, margin: 2 })).then(image => { if (!cancelled) setQr(image) }).catch(() => {})
    return () => { cancelled = true }
  }, [setupKey, email])
  return <div>
    {qr && <img src={qr} width={180} height={180} alt="Authenticator setup QR code" />}
    <details><summary>Enter the setup key manually</summary><code>{setupKey}</code></details>
    <label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
  </div>
}

