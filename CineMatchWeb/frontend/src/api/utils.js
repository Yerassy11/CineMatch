export function destination(value) {
  return /^\/(?![\/\\])[^\s\\]*$/.test(value) ? value : '/'
}
export function position(time, duration, end = false) {
  return end ? duration : Math.min(duration, Math.max(0, Math.floor(time) || 0))
}
export function clock(n) {
  const hours = Math.floor(n / 3600)
  const minutes = Math.floor(n / 60) % 60
  const seconds = String(n % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}
export const active = (sub) =>
  sub?.plan === 'premium' && Date.parse(sub.expires_at) > Date.now()
