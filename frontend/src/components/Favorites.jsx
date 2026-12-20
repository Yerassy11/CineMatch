import { useMemo, useState, useSyncExternalStore } from 'react'
import { Heart } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../Session'
import { IconButton } from './ui/Controls'

const changed = 'cinematch:favorites'
function subscribe(update) {
  window.addEventListener(changed, update)
  window.addEventListener('storage', update)
  return () => {
    window.removeEventListener(changed, update)
    window.removeEventListener('storage', update)
  }
}

export function useFavorites() {
  const { user } = useSession()
  const key = user && 'cinematch.favorites.' + user.id
  const raw = useSyncExternalStore(subscribe, () => key && localStorage.getItem(key))
  const ids = useMemo(() => {
    try {
      const list = JSON.parse(raw)
      return Array.isArray(list) ? [...new Set(list.filter(Number.isSafeInteger))] : []
    } catch {
      return []
    }
  }, [raw])
  function toggle(id) {
    if (!key) return
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [id, ...ids]
    localStorage.setItem(key, JSON.stringify(next))
    window.dispatchEvent(new Event(changed))
  }
  return { ids, toggle }
}

export function Favorite({ id }) {
  const { t } = useTranslation()
  const { user } = useSession()
  const go = useNavigate()
  const { pathname, search } = useLocation()
  const { ids, toggle } = useFavorites()
  const selected = ids.includes(id)
  const [failed, setFailed] = useState(false)
  function change() {
    if (!user) return go('/login', { state: { from: pathname + search } })
    try {
      toggle(id)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }
  return (
    <>
      <IconButton
        label={t(selected ? 'favorites.remove' : 'favorites.add')}
        aria-pressed={selected}
        onClick={change}
      >
        <Heart size={19} fill={selected ? 'currentColor' : 'none'} />
      </IconButton>
      {failed && <span role="alert">{t('error')}</span>}
    </>
  )
}
