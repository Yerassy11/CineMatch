import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { savedLanguage } from './i18n'
import { request } from './api/client'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { State } from './components/Common'
const Context = createContext(null)
export const useSession = () => useContext(Context)
export function Session({ children }) {
  const initialized = useRef(null)
  const cache = useQueryClient()
  const [token, setToken] = useState(() => sessionStorage.getItem('session'))
  const { i18n } = useTranslation(),
    lang = i18n.resolvedLanguage
  function clear() {
    sessionStorage.removeItem('session')
    initialized.current = null
    setToken(null)
    cache.clear()
  }
  async function call(path, options = {}) {
    try {
      return await request(path, { token, ...options })
    } catch (e) {
      if (
        e.status === 401 &&
        token &&
        token === sessionStorage.getItem('session')
      )
        clear()
      throw e
    }
  }
  const profile = useQuery({
    queryKey: ['me'],
    enabled: !!token,
    queryFn: ({ signal }) => call('me', { signal }),
  })
  const user = token ? profile.data : null
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  async function login(body) {
    const { access_token } = await request('auth/login', {
      method: 'POST',
      body,
    })
    sessionStorage.setItem('session', access_token)
    setToken(access_token)
  }
  const edit = useMutation({
    scope: { id: 'profile' },
    mutationFn: (body) =>
      call('me', {
        method: 'PUT',
        lang: body.language,
        body: {
          display_name: cache.getQueryData(['me'])?.display_name,
          ...body,
        },
      }),
    onSuccess: (data) => {
      if (token === sessionStorage.getItem('session'))
        cache.setQueryData(['me'], data)
    },
  })
  // Reconcile once per session. Slow profile writes must not undo a newer choice.
  const saveProfile = edit.mutate
  useEffect(() => {
    if (!user || initialized.current === user.id) return
    initialized.current = user.id
    const selected = savedLanguage()
    if (!selected) {
      localStorage.setItem('lang', user.language)
      i18n.changeLanguage(user.language)
    } else if (selected !== user.language) {
      saveProfile({ language: selected })
    }
  }, [user, i18n, saveProfile])

  function changeLanguage(language) {
    localStorage.setItem('lang', language)
    i18n.changeLanguage(language)
    if (user) edit.mutate({ language })
  }
  const logout = useMutation({
    mutationFn: async () => {
      try {
        await call('auth/logout', { method: 'POST' })
      } finally {
        clear()
      }
    },
  })
  if (token && !user)
    return (
      <>
        <State query={profile} />
        {profile.error && <button onClick={clear}>{i18n.t('logout')}</button>}
      </>
    )
  return (
    <Context.Provider
      value={{ user, call, lang, login, edit, logout, changeLanguage }}
    >
      {children}
    </Context.Provider>
  )
}
export function Guard({ admin }) {
  const { user } = useSession(),
    loc = useLocation()
  if (!user)
    return (
      <Navigate
        replace
        to="/login"
        state={{ from: loc.pathname + loc.search }}
      />
    )
  if (admin && user.role !== 'admin') return <Navigate replace to="/403" />
  return <Outlet />
}
export function useData(path, params, enabled = true, options = {}) {
  const { call, lang } = useSession()
  return useQuery({
    ...options,
    queryKey: [path, lang, params],
    enabled,
    queryFn: ({ signal }) => call(path, { params, signal, lang }),
  })
}
export function useLibrary(path) {
  const { user } = useSession()
  return useData('me/' + path, undefined, !!user)
}
export function useWrite(prefix, ...related) {
  const cache = useQueryClient(),
    { call } = useSession()
  return useMutation({
    mutationFn: ({ path = prefix, method = 'PUT', body }) =>
      call(path, { method, body }),
    onSuccess: () => Promise.all(
      [prefix, ...related].map((key) => cache.invalidateQueries({ queryKey: [key] })),
    ),
  })
}
