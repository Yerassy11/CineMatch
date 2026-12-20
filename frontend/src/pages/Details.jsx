import { Clapperboard, Film, Lock, Play } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useData } from '../Session'
import { clock } from '../api/utils'
import { State } from '../components/Common'
import MovieFeedback from '../components/MovieFeedback'
import { Save } from '../components/Movies'
import { Button } from '../components/ui/Controls'
import { ClipPlayback } from './Player'
import s from './Details.module.css'

function MovieDetails({ movie }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const selected = movie.clips.find((clip) => String(clip.id) === params.get('clip')) ?? movie.clips[0]

  function selectClip(clipId) {
    const next = new URLSearchParams(params)
    next.set('clip', String(clipId))
    setParams(next)
  }

  return (
    <article className={s.details}>
      <header className={s.hero}>
        <div className={s.poster} aria-hidden="true">
          <Film size={42} strokeWidth={1.4} />
          {movie.poster_url && (
            <img
              key={movie.poster_url}
              src={movie.poster_url}
              alt=""
              onError={(event) => event.currentTarget.hidden = true}
            />
          )}
        </div>
        <div className={s.summary}>
          <p className={s.metadata}>{movie.genre.name} <span>·</span> {movie.release_year}</p>
          <h1>{movie.title}</h1>
          <p className={s.description}>{movie.description}</p>
        </div>
        <div className={s.actions}>
          {selected && (
            <Button as="a" variant="accent" href="#movie-clips">
              <Play size={17} aria-hidden="true" />
              {t('play')}
            </Button>
          )}
          <Save id={movie.id} />
        </div>
      </header>

      <section id="movie-clips" className={s.section} aria-labelledby="clips-heading" tabIndex={-1}>
        <h2 id="clips-heading">{t('clips')}</h2>
        {selected ? (
          <div className={s.watch} data-playlist={movie.clips.length > 1}>
            <div className={s.current}>
              <ClipPlayback key={selected.id} clip={selected} />
              <div className={s.clipTitle}>
                <h3>{selected.title}</h3>
                <small>{clock(selected.duration_seconds)}</small>
              </div>
            </div>
            {movie.clips.length > 1 && (
              <ul className={s.playlist}>
                {movie.clips.map((clip) => {
                  const Icon = clip.premium_only ? Lock : Play
                  return (
                    <li key={clip.id}>
                      <button
                        type="button"
                        aria-current={selected.id === clip.id ? 'true' : undefined}
                        aria-label={clip.premium_only ? clip.title + ' · Premium' : undefined}
                        onClick={() => selectClip(clip.id)}
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span>{clip.title}</span>
                        <small>{clock(clip.duration_seconds)}</small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className={s.empty}>
            <Clapperboard size={23} aria-hidden="true" />
            <p>{t('playback.noClips')}</p>
          </div>
        )}
      </section>
      <div className={s.section}>
        <MovieFeedback movieId={movie.id} />
      </div>
    </article>
  )
}

export default function Details() {
  const { movieId } = useParams()
  const query = useData('movies/' + encodeURIComponent(movieId))

  return (
    <State query={query}>
      {query.data && <MovieDetails key={query.data.id} movie={query.data} />}
    </State>
  )
}
