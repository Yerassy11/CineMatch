import i18n from '../i18n.js'

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.message || i18n.t('error'))
    this.name = 'ApiError'
    this.status = status
    this.code = data?.code
    this.fields = data?.fields ?? []
  }
}

export async function request(
  path,
  {
    binary = false,
    method = 'GET',
    params,
    lang = i18n.resolvedLanguage,
    token,
    body,
    file,
    signal,
  } = {},
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries({ ...params, lang })) {
    if (value != null) query.set(key, value)
  }
  const headers = { Accept: binary ? 'video/mp4' : 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (file) headers['Content-Type'] = file.type || 'application/octet-stream'
  else if (body !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetch(
    '/api/v1/' + path.replace(/^\/+/, '') + '?' + query,
    {
      method,
      headers,
      signal,
      body: file ?? JSON.stringify(body),
    },
  )
  if (response.status === 204) return undefined
  if (!response.ok) {
    throw new ApiError(response.status, await response.json().catch(() => null))
  }
  return binary ? response.blob() : response.json()
}
