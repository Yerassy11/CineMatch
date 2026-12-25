import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { CircleCheck, Sparkles, X } from 'lucide-react'
import { useData, useSession } from '../Session'
import { Failure, State } from '../components/Common'
import { MovieCard, Poster } from '../components/Movies'
import { Button, IconButton } from '../components/ui/Controls'
import s from './ForYou.module.css'
import home from './Home.module.css'

const preferencesPath = 'recommendations/preferences'

function Picker({ settings, close }) {
  const { t } = useTranslation()
  const { call, lang } = useSession()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const dialog = useRef(null)
  const [movies, setMovies] = useState([])
  const [genres, setGenres] = useState(settings.selected)
  const [search, setSearch] = useState('')
  const [q, setQuery] = useState('')
  const choices = useData('recommendations/popular', { q })
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  const save = useMutation({
    mutationFn: (skip) => call('recommendations/cold', {
      method: 'POST', lang, body: skip ? { skip } : { genres, movie_ids: movies.map((m) => m.id) },
    }),
    onSuccess: async (data, skip) => {
      cache.setQueriesData({ queryKey: [preferencesPath] }, (prev) =>
        prev && { ...prev, prompt: false, selected: skip ? prev.selected : genres })
      if (!skip) {
        await Promise.all(['me/favorites', 'me/recommendations'].map((key) =>
          cache.invalidateQueries({ queryKey: [key] })))
        cache.setQueryData(['me/recommendations', lang, 20], data)
        navigate('/for-you')
      }
      close()
    },
  })
  function dismiss() {
    if (save.isPending) return
    if (settings.prompt) save.mutate(true)
    else close()
  }
  function toggle(movie) {
    setMovies((list) => list.some((m) => m.id === movie.id)
      ? list.filter((m) => m.id !== movie.id) : [...list, movie])
  }
  const ready = movies.length === 5 || (movies.length === 0 && (genres.length || settings.selected.length))
  return (
    <dialog className={s.dialog} ref={dialog} aria-labelledby="taste-title"
      onCancel={(event) => { event.preventDefault(); dismiss() }}>
      <header className="row">
        <h2 id="taste-title">{t('taste.question')}</h2>
        <IconButton className="right" label={t('close')} onClick={dismiss}><X /></IconButton>
      </header>
      <p>{t('taste.hint')}</p>
      <div className={s.scroll}>
        <div className="row">
          {settings.genres.map((genre) => (
            <button key={genre} className={s.tag} aria-pressed={genres.includes(genre)}
              onClick={() => setGenres(genres.includes(genre) ? genres.filter((g) => g !== genre) : [...genres, genre])}>
              {t('taste.genres.' + genre, { defaultValue: genre })}
            </button>
          ))}
        </div>
        <input type="search" aria-label={t('search')} placeholder={t('find')} maxLength={100}
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <State query={choices} empty={!choices.data?.recommendations.length}>
          <div className={s.choices}>
            {choices.data?.recommendations.map((movie) => {
              const selected = movies.some((m) => m.id === movie.id)
              return (
                <button key={movie.id} className={s.choice} aria-pressed={selected}
                  disabled={!selected && movies.length === 5} onClick={() => toggle(movie)}>
                  <Poster movie={movie} />
                  {selected && <CircleCheck fill="var(--accent)" />}
                  <span>{movie.title} {movie.year}</span>
                </button>
              )
            })}
          </div>
        </State>
      </div>
      <Failure error={save.error} />
      {!!movies.length && <div className={s.selected}>
        {movies.map((movie) => <button key={movie.id} className={s.tag} onClick={() => toggle(movie)}>
          {movie.title} ×
        </button>)}
      </div>}
      <div className="row">
        <Button disabled={save.isPending} onClick={dismiss}>{t('taste.later')}</Button>
        <Button variant="accent" className="right" disabled={!ready || save.isPending}
          onClick={() => save.mutate(false)}>{t('taste.apply')} · {movies.length}/5</Button>
      </div>
    </dialog>
  )
}

export function PreferencePrompt() {
  const { user } = useSession()
  const settings = useData(preferencesPath, undefined, !!user)
  return user && settings.data?.prompt ? <Picker settings={settings.data} close={() => {}} /> : null
}

export function RelatedMovies({ movieId, roomId }) {
  const { t } = useTranslation()
  const query = useData(roomId ? 'recommendations/group/' + roomId : 'recommendations/similar/' + movieId)
  if (!query.data?.recommendations.length) return null
  return (
    <section className={home.shelf}>
      <h2>{t(roomId ? 'taste.together' : 'taste.related')}</h2>
      <div className={home.rail}>
        {query.data.recommendations.map((movie) => <MovieCard key={movie.id} movie={movie} />)}
      </div>
    </section>
  )
}

export default function ForYou() {
  const { t } = useTranslation()
  const { call, lang } = useSession()
  const [editing, setEditing] = useState(false)
  const settings = useData(preferencesPath)
  const feed = useQuery({
    queryKey: ['me/recommendations', lang, 20],
    queryFn: ({ signal }) => call('recommendations/me', { method: 'POST', signal, lang }),
  })
  return (
    <>
      <div className={s.heading}>
        <div>
          <h1>{t('taste.title')}</h1>
          {feed.data && <p>{t('taste.' + (feed.data.mode === 'genres' ? 'genresMode' : feed.data.mode))}</p>}
        </div>
        {!!settings.data?.genres.length && <Button variant="accent" onClick={() => setEditing(true)}>
          <Sparkles size={18} />{t('taste.improve')}
        </Button>}
      </div>
      <Failure error={settings.error} retry={settings.refetch} />
      {editing && <Picker settings={settings.data} close={() => setEditing(false)} />}
      <State query={feed} empty={!feed.data?.recommendations.length && feed.data?.mode !== 'unavailable'}>
        <div className={s.grid}>
          {feed.data?.recommendations.map((movie) => (
            <div key={movie.id}>
              <MovieCard movie={movie} />
              <p>{t('taste.reason.' + movie.reason, { title: movie.based_on })}</p>
            </div>
          ))}
        </div>
      </State>
    </>
  )
}
