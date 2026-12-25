import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession, useWrite } from '../Session'
import { IconButton } from './ui/Controls'

export function useFavorites() {
  const { user, lang, call } = useSession()
  const cache = useQueryClient()
  return useQuery({
    queryKey: ['me/favorites', lang, user?.id],
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const key = 'cinematch.favorites.' + user.id
      let movieIds = []
      try {
        const stored = JSON.parse(localStorage.getItem(key))
        if (Array.isArray(stored)) {
          movieIds = [...new Set(stored.filter((id) => Number.isSafeInteger(id) && id > 0))]
        }
      } catch {}
      for (let offset = 0; offset < movieIds.length; offset += 500) {
        await call('me/favorites/import', {
          method: 'POST', body: { movie_ids: movieIds.slice(offset, offset + 500) }, signal,
        })
      }
      if (movieIds.length) {
        localStorage.removeItem(key)
        cache.invalidateQueries({ queryKey: ['me/recommendations'] })
      }
      return call('me/favorites', { lang, signal })
    },
  })
}

export function Favorite({ id }) {
  const { t } = useTranslation()
  const { user } = useSession()
  const go = useNavigate()
  const { pathname, search } = useLocation()
  const favorites = useFavorites()
  const write = useWrite('me/favorites', 'me/recommendations')
  const selected = favorites.data?.some((movie) => movie.id === id) ?? false
  function change() {
    if (!user) return go('/login', { state: { from: pathname + search } })
    if (favorites.isError) return favorites.refetch()
    write.mutate({ path: 'me/favorites/' + id, method: selected ? 'DELETE' : 'PUT' })
  }
  return (
    <>
      <IconButton
        label={t(selected ? 'favorites.remove' : 'favorites.add')}
        aria-pressed={selected}
        disabled={(!!user && !favorites.isError && favorites.isPending) || write.isPending}
        onClick={change}
      >
        <Heart size={19} fill={selected ? 'currentColor' : 'none'} />
      </IconButton>
      {(favorites.isError || write.isError) && <span role="alert">{t('error')}</span>}
    </>
  )
}
