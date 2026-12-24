import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Bookmark, Heart, Play, Star } from 'lucide-react'
import { useData, useLibrary, useSession } from '../Session'
import { clock } from '../api/utils'
import { State, Failure } from '../components/Common'
import { useFavorites } from '../components/Favorites'
import { MovieCard } from '../components/Movies'
import s from './Profile.module.css'

function ContinueCard({ entry }) {
  const { clip, position_seconds: time } = entry
  const { data: movie } = useData('movies/' + clip.movie_id)
  const art = movie?.backdrop_url || movie?.poster_url
  return (
    <Link className={s.resume} to={'/watch/' + clip.id}>
      <div className={s.thumbnail}>
        {art && <img src={art} alt="" />}
        <Play size={38} fill="currentColor" />
      </div>
      <strong>{movie?.title || clip.title}</strong>
      <small>
        {clock(time)} / {clock(clip.duration_seconds)}
      </small>
      <progress aria-label={movie?.title || clip.title} max={clip.duration_seconds} value={time} />
    </Link>
  )
}

function ContinueWatching() {
  const { t } = useTranslation()
  const history = useLibrary('progress')
  const entries = history.data?.filter((p) => !p.completed && p.position_seconds > 0).slice(0, 3)
  return (
    <section className={s.block}>
      <div className="row">
        <h2>{t('continue')}</h2>
        <Link className="right" to="/history">
          {t('cinema.view')} →
        </Link>
      </div>
      <State query={history}>
        {entries?.length ? (
          <div className={s.watching}>
            {entries.map((entry) => (
              <ContinueCard key={entry.clip.id} entry={entry} />
            ))}
          </div>
        ) : (
          <p>{t('favorites.noProgress')}</p>
        )}
      </State>
    </section>
  )
}

function Activity({ stats }) {
  const { call, lang } = useSession()
  const { t } = useTranslation()
  const ratings = useQuery({
    queryKey: ['me/feedback', lang, 'rating-count'],
    queryFn: async ({ signal }) => {
      let count = 0
      const limit = 100
      for (;;) {
        const page = await call('me/feedback', {
          params: { section: 'ratings', offset: count, limit },
          signal,
          lang,
        })
        count += page.length
        if (page.length < limit) return count
      }
    },
  })
  return (
    <section className={s.box}>
      <h2>{t('favorites.activity')}</h2>
      <div className={s.metrics}>
        <Link to="/history">
          <Play /> <strong>{stats.watched}</strong>
          {t('profilePage.watched')}
        </Link>
        <Link to="?tab=ratings">
          <Star />
          <strong>{ratings.data ?? '…'}</strong>
          {t('favorites.ratings')}
        </Link>
        <Link to="?tab=watchlist">
          <Bookmark />
          <strong>{stats.watchlist}</strong>
          {t('watchlist')}
        </Link>
      </div>
      <Failure error={ratings.error} retry={ratings.refetch} />
    </section>
  )
}

function ProfileFriend({ person }) {
  const { data } = useData('profiles/' + person.id)
  return (
    <Link className={s.friend} to={'/profiles/' + person.id}>
      <span>
        {data?.avatar_url ? (
          <img src={data.avatar_url} alt="" />
        ) : (
          Array.from(person.display_name)[0]
        )}
      </span>
      {person.display_name}
    </Link>
  )
}

export default function ProfileOverview({ stats }) {
  const { t } = useTranslation()
  const { lang, call } = useSession()
  const { ids } = useFavorites()
  const [all, setAll] = useState(false)
  const friends = useData('me/friends', { limit: 3 })
  const favorites = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['movies/' + id, lang, undefined],
      queryFn: ({ signal }) => call('movies/' + id, { lang, signal }),
      retry: false,
    })),
  })
  const movies = favorites.flatMap((q) => (q.data ? [q.data] : []))
  const genres = [...new Set(movies.map((m) => m.genre.name))]
  const failed = favorites.find((q) => q.error)
  return (
    <div className={s.dashboard}>
      <div className={s.column}>
        <ContinueWatching />
        <section className={s.block}>
          <div className="row">
            <h2>
              <Heart size={21} />
              {t('favorites.title')}
            </h2>
            {movies.length > 5 && (
              <button className="right" onClick={() => setAll(!all)} aria-expanded={all}>
                {t(all ? 'favorites.less' : 'cinema.view')}
              </button>
            )}
          </div>
          {!ids.length && <p>{t('favorites.empty')}</p>}
          {favorites.some((q) => q.isPending) && <small role="status">{t('loading')}</small>}
          <Failure error={failed?.error} retry={failed?.refetch} />
          {!!movies.length && (
            <div className={s.favorites}>
              {(all ? movies : movies.slice(0, 5)).map((movie) => (
                <MovieCard key={movie.id} movie={movie} />
              ))}
            </div>
          )}
          <small>{t('favorites.local')}</small>
        </section>
      </div>
      <div className={s.column}>
        {stats && <Activity stats={stats} />}
        <section className={s.box}>
          <div className="row">
            <h2>
              {t('friends')} {stats && '· ' + stats.friends}
            </h2>
            <Link className="right" to="/friends">
              {t('cinema.view')} →
            </Link>
          </div>
          <State query={friends} empty={!friends.data?.length}>
            {friends.data?.map((p) => (
              <ProfileFriend key={p.id} person={p} />
            ))}
          </State>
        </section>
        {!!genres.length && (
          <section className={s.box}>
            <h2>{t('favorites.genres')}</h2>
            <div className="row">
              {genres.map((name) => (
                <span key={name} className="chip">
                  {name}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
