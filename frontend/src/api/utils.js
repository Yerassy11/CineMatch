export function destination(value) {
  return /^\/(?![\/\\])[^\s\\]*$/.test(value) ? value : '/'
}
export function position(time, duration, end = false) {
  return end ? duration : Math.min(duration, Math.max(0, Math.floor(time) || 0))
}
export const clock = (n) =>
  Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
export const active = (sub) =>
  sub?.plan === 'premium' && Date.parse(sub.expires_at) > Date.now()
