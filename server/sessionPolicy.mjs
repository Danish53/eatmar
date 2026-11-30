function minutes(name, fallback, maximum) {
  const value = process.env[name]
  if (value == null || value === '') return fallback * 60_000
  const count = Number(value)
  if (!Number.isSafeInteger(count) || count < 1 || count > maximum) {
    throw new Error(name + ' must be an integer between 1 and ' + maximum + ' minutes.')
  }
  return count * 60_000
}

export const sessionLifetime = minutes('ASP_SESSION_LIFETIME_MINUTES', 480, 1440)
const configuredIdle = minutes('ASP_SESSION_IDLE_MINUTES', 1440, 1440)
export const sessionIdleLimit = value => Math.min(value * 60_000, configuredIdle, sessionLifetime)
export const sessionIdle = sessionIdleLimit(60)
