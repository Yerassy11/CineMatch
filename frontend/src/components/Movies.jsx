import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Bookmark, Play } from 'lucide-react'
import { IconButton, Badge, Button } from './ui/Controls'
import { useLibrary, useWrite, useSession } from '../Session'
import { Failure, State } from './Common'
import { clock } from '../api/utils'
import s from './Movies.module.css'

const entryPath = (movie) => (movie.kind === 'series' ? '/series/' : '/movies/') + movie.id

export function Art({ movie, wide }) {
  const url = (wide && movie.backdrop_url) || movie.poster_url
  return (
    <div
      aria-hidden
      data-scene={movie.id % 3}
      data-portrait={wide && !movie.backdrop_url && !!movie.poster_url}
      className={s.art}
      style={{
        '--h': [346, 209, 328, 29, 165][movie.id % 5],
        '--x': 35 + ((movie.id * 17) % 38) + '%',
      }}
    >
      <i />
      <b />
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          loading={wide ? 'eager' : 'lazy'}
          onError={(e) => e.currentTarget.removeAttribute('src')}
        />
      )}
    </div>
  )
}
export function Save({ id }) {
  const { user } = useSession(),
    q = useLibrary('watchlist'),
    write = useWrite('me/watchlist', 'me/profile-overview'),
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
    <article className={s.card} data-kind={m.kind}>
      <Link to={entryPath(m)}>
        <Art movie={m} />
        <section>
          <small>
            {m.genre.name} · {m.release_year}
          </small>
          <h3>{m.title}</h3>
          <p>{m.description}</p>
        </section>
      </Link>
      <Save id={m.id} />
    </article>
  )
}
export function Grid({ movies }) {
  return (
    <div className="grid">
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
export function History({ partial = false }) {
  const q = useLibrary('progress'),
    { t } = useTranslation()
  const items =
    q.data?.filter(
      (p) => !partial || (!p.completed && p.position_seconds > 0),
    ) ?? []
  if (partial && q.data && !items.length) return null
  return (
    <>
      <h2>{t(partial ? 'continue' : 'history')}</h2>
      <State query={q} empty={!items.length}>
        <Clips clips={items.map((p) => p.clip)} progress={items} />
      </State>
    </>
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
export function Feature({ movie: m, home }) {
  const { t } = useTranslation()
  return (
    <section className={s.feature}>
      <Art movie={m} wide />
      <div className={s.copy}>
        <small>
          {home && t('focus') + '  /  '}
          {m.genre.name} · {m.release_year}
        </small>
        <h1>{m.title}</h1>
        {home && <p>{m.description}</p>}
        <div className="row">
          {home ? (
            <Button as={Link} to={entryPath(m)}>
              {t('movie')}
            </Button>
          ) : null}
          <Save id={m.id} />
        </div>
      </div>
    </section>
  )
}
