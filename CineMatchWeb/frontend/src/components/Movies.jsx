import { Favorite } from './Favorites'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Bookmark, Film, Play } from 'lucide-react'
import { IconButton, Badge } from './ui/Controls'
import { useData, useLibrary, useWrite, useSession } from '../Session'
import { Failure, State } from './Common'
import { clock } from '../api/utils'
import s from './Movies.module.css'

const entryPath = (movie) => (movie.kind === 'series' ? '/series/' : '/movies/') + movie.id

export function Poster({ movie, loading = 'lazy' }) {
  return (
    <div className={s.poster} aria-hidden="true">
      <Film size={42} strokeWidth={1.4} />
      {movie.poster_url && (
        <img
          key={movie.poster_url}
          src={movie.poster_url}
          alt=""
          loading={loading}
          onLoad={(e) => (e.currentTarget.dataset.ready = true)}
          onError={(event) => {
            event.currentTarget.hidden = true
          }}
        />
      )}
    </div>
  )
}
function MovieMeta({ movie }) {
  const { t } = useTranslation()
  return (
    <small className={s.metadata}>
      {movie.genre.name}{movie.release_year != null && <> · {movie.release_year}</>}
      {movie.has_video === false && <> · {t('playback.noClips')}</>}
    </small>
  )
}
function PremiumLabel() {
  const { t } = useTranslation()
  return <span className={s.premiumLabel}>{t('cinema.premiumOnly')}</span>
}
export function Save({ id }) {
  const { user } = useSession(),
    q = useLibrary('watchlist'),
    write = useWrite('me/watchlist', 'me/profile-overview', 'me/recommendations'),
    { t } = useTranslation(),
    go = useNavigate(),
    loc = useLocation()
  const saved = q.data?.some((m) => m.id === id)
  return (
    <div>
      <IconButton
        label={t(saved ? 'remove' : 'save')}
        aria-pressed={!!saved}
        disabled={write.isPending || (!!user && q.isPending)}
        onClick={() =>
          !user
            ? go('/login', { state: { from: loc.pathname + loc.search } })
            : q.error
              ? q.refetch()
              : write.mutate({
                  path: 'me/watchlist/' + id,
                  method: saved ? 'DELETE' : 'PUT',
                })
        }
      >
        <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
      </IconButton>
      <Failure error={write.error} />
      {q.error && <Failure error={q.error} retry={q.refetch} />}
    </div>
  )
}
export function MovieCard({ movie: m }) {
  return (
    <article className={s.card}>
      <Link to={entryPath(m)}>
        <Poster movie={m} />
        <div className={s.cardCopy}>
          <h3>{m.title}</h3>
          <MovieMeta movie={m} />
          {m.premium_only && <PremiumLabel />}
        </div>
      </Link>
      <div className={s.quick}>
        <Save id={m.id} />
        <Favorite id={m.id} />
      </div>
    </article>
  )
}
export function Grid({ movies }) {
  return (
    <div className={s.grid}>
      {movies.map((m) => (
        <MovieCard key={m.id} movie={m} />
      ))}
    </div>
  )
}
export function Clips({ clips, progress = [] }) {
  const { t } = useTranslation()
  return clips.map((c) => {
    const p = progress.find((item) => item.clip.id === c.id)
    return (
      <Link key={c.id} className="panel row" to={'/watch/' + c.id}>
        <Play size={18} />
        <strong>{c.title}</strong>
        {c.premium_only && <Badge>Premium</Badge>}
        <small>
          {p ? clock(p.position_seconds) + ' / ' : ''}
          {clock(c.duration_seconds)}
        </small>
        <span className="right">
          {t(p?.completed ? 'again' : p?.position_seconds ? 'resume' : 'play')}
        </span>
        {p && <progress value={p.position_seconds} max={c.duration_seconds} />}
      </Link>
    )
  })
}
function Resume({ item }) {
  const { t } = useTranslation()
  const { clip, position_seconds: time } = item
  const { data: movie } = useData('movies/' + clip.movie_id)
  return (
    <Link className={s.resume} to={'/watch/' + clip.id}>
      <span className={s.cover} aria-hidden="true">
        {movie?.poster_url ? <img src={movie.poster_url} alt="" /> : <Film />}
      </span>
      <Play fill="currentColor" aria-label={t('cinema.resume')} />
      <div>
        <strong>{movie?.title || clip.title}</strong>
        <small>
          {clock(time)} / {clock(clip.duration_seconds)}
        </small>
        <progress
          aria-label={movie?.title || clip.title}
          value={time}
          max={clip.duration_seconds}
        />
      </div>
    </Link>
  )
}

export function History({ partial = false }) {
  const q = useLibrary('progress'),
    { t } = useTranslation()
  const items = q.data?.filter((p) => !partial || (!p.completed && p.position_seconds > 0)) ?? []
  if (partial && q.data && !items.length) return null
  return (
    <section className={s.history}>
      <div className="row">
        <h2>{t(partial ? 'continue' : 'history')}</h2>
        {partial && (
          <Link className="right" to="/history">
            {t('cinema.view')} →
          </Link>
        )}
      </div>
      <State query={q} empty={!items.length}>
        <div className={s.resumes}>
          {(partial ? items.slice(0, 2) : items).map((item) => (
            <Resume key={item.clip.id} item={item} />
          ))}
        </div>
      </State>
    </section>
  )
}
export function Watchlist() {
  const q = useLibrary('watchlist'),
    { t } = useTranslation()
  return (
    <>
      <h1>{t('watchlist')}</h1>
      <State query={q} empty={!q.data?.length}>
        <Grid movies={q.data} />
      </State>
    </>
  )
}
export function MovieHeader({ movie, backdropUrl, children }) {
  const { t } = useTranslation()
  const [failedBackdrop, setFailedBackdrop] = useState(null)
  const backdrop = backdropUrl && backdropUrl !== failedBackdrop ? backdropUrl : null

  return (
    <header className={s.hero} data-layout={backdrop ? 'backdrop' : undefined}>
      {backdrop ? (
        <img
          className={s.backdrop}
          src={backdrop}
          alt=""
          fetchPriority="high"
          onError={() => setFailedBackdrop(backdrop)}
        />
      ) : (
        <Poster movie={movie} loading="eager" />
      )}
      <div className={s.summary}>
        <MovieMeta movie={movie} />
        {movie.premium_only && <PremiumLabel />}
        <h1>{movie.title}</h1>
        <dl className={s.credit}>
          <dt>{t(movie.kind === 'series' ? 'movieCredits.creator' : 'movieCredits.director')}</dt>
          <dd>{movie.creator || t('movieCredits.unknown')}</dd>
        </dl>
        <p>{movie.description}</p>
      </div>
      <div className={s.actions}>
        {children}
        <Save id={movie.id} />
        <Favorite id={movie.id} />
      </div>
    </header>
  )
}
