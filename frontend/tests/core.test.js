import test from 'node:test'
import assert from 'node:assert/strict'
import { destination, active, position, clock } from '../src/api/utils.js'
import { request, ApiError } from '../src/api/client.js'
import i18n, { languages, labels } from '../src/i18n.js'
import { roomPosition } from '../src/pages/useWatchRoom.js'

test('return path stays within the application', () => {
  for (const url of [
    '//example.com',
    '/\\example.com',
    'https://example.com',
    null,
  ])
    assert.equal(destination(url), '/')
  assert.equal(destination('/watch/12'), '/watch/12')
})
test('integer progress never exceeds duration', () => {
  assert.equal(position(8.8, 9), 8)
  assert.equal(position(-2, 9), 0)
  assert.equal(position(18, 9), 9)
  assert.equal(position(8.8, 9, true), 9)
  assert.equal(clock(127), '2:07')
})
test('room playback advances from the received clock and stops at the video duration', () => {
  const state = { position: 5, playing: true, receivedAt: 2000 }
  assert.equal(roomPosition(state, 10, 3500), 6.5)
  assert.equal(roomPosition(state, 10, 9000), 10)
  assert.equal(roomPosition({ ...state, playing: false }, 10, 9000), 5)
})
test('only unexpired premium grants access', () => {
  const expires_at = new Date(Date.now() + 60000).toISOString()
  assert.ok(active({ plan: 'premium', expires_at }))
  assert.ok(!active({ plan: 'free', expires_at }))
  assert.ok(!active({ plan: 'premium', expires_at: '2000-01-01' }))
})
test('all locales have matching keys, errors and interpolation parameters', () => {
  function contract(bundle) {
    return Object.fromEntries(
      Object.entries(bundle).map(([key, value]) => {
        if (typeof value === 'object') return [key, contract(value)]
        assert.ok(value.trim())
        return [key, (value.match(/{{\w+}}/g) ?? []).sort()]
      }),
    )
  }
  assert.deepEqual(
    languages.map((code) => labels[code]),
    ['KZ', 'RU', 'EN'],
  )
  const schema = (lang) => contract(i18n.getResourceBundle(lang, 'translation'))
  for (const lang of languages) assert.deepEqual(schema(lang), schema('en'))
})
test('localized requests follow the active language including kk', async (t) => {
  const previous = i18n.language
  t.after(() => i18n.changeLanguage(previous))
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(new URL(url, 'http://localhost').searchParams.get('lang'))
    return Response.json([])
  })
  for (const lang of languages) {
    await i18n.changeLanguage(lang)
    await request('movies')
  }
  assert.deepEqual(calls, ['kk', 'ru', 'en'])
})
test('authenticated requests carry token only in headers and handle 204', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, '/api/v1/me/watchlist/1?lang=en')
    assert.equal(opts.headers.Authorization, 'Bearer sample')
    return new Response(null, { status: 204 })
  })
  assert.equal(
    await request('me/watchlist/1', {
      method: 'PUT',
      lang: 'en',
      token: 'sample',
    }),
    undefined,
  )
})
test('backend validation and access errors survive transport', async (t) => {
  for (const status of [401, 403, 404, 409, 422, 503]) {
    const mock = t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ code: 'invalid_request', fields: [] }, { status }),
    )
    await assert.rejects(
      request('me'),
      (e) =>
        e instanceof ApiError &&
        e.status === status &&
        e.code === 'invalid_request',
    )
    mock.mock.restore()
  }
})
test('binary stream is returned as Blob', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(new Uint8Array(8)),
  )
  assert.equal((await request('clips/1/stream', { binary: true })).size, 8)
})
