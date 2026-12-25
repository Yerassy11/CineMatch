import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Clapperboard, Lock, Play } from 'lucide-react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useData, useSession } from '../Session'
import { clock } from '../api/utils'
import { State } from '../components/Common'
import MovieFeedback from '../components/MovieFeedback'
import { RelatedMovies } from './ForYou'
import { MovieHeader } from '../components/Movies'
import { Button } from '../components/ui/Controls'
import { ClipPlayback } from './Player'
import WatchTogetherButton from '../components/WatchTogetherButton'
import s from './Details.module.css'

function MovieDetails({ movie }) {
  const { t } = useTranslation()
  const { user, call } = useSession()
  const recorded = useRef(null)
  useEffect(() => {
    if (!user || recorded.current === user.id) return
    recorded.current = user.id
    call('me/movie-clicks/' + movie.id, { method: 'POST' }).catch(() => {})
  }, [user, call, movie.id])
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const videoSection = useRef(null)
  const isSeries = movie.kind === 'series'
  const episodes = isSeries ? movie.clips.filter((clip) => !clip.is_trailer) : []
  const mainVideo = isSeries ? episodes[0] : movie.clips.find((clip) => !clip.is_trailer)
  const trailer = movie.clips.find((clip) => clip.is_trailer)
  const requestedClip = movie.clips.find((clip) => String(clip.id) === params.get('clip'))
  const selected = requestedClip ?? mainVideo ?? trailer
  const episodeIndex = episodes.findIndex((clip) => clip.id === selected?.id)
  const previousEpisode = episodeIndex > 0 ? episodes[episodeIndex - 1] : undefined
  const nextEpisode = episodeIndex >= 0 ? episodes[episodeIndex + 1] : undefined
  const showPlaylist = movie.clips.length > 1 || (isSeries && episodes.length > 0)

  useEffect(() => {
    if (hash === '#movie-clips') videoSection.current?.scrollIntoView({ block: 'start' })
  }, [hash])

  function episodeLabel(clip) {
    return isSeries && !clip.is_trailer && clip.episode_number != null
      ? t('playback.episodeLabel', { season: clip.season_number ?? 1, episode: clip.episode_number })
      : null
  }

  function selectClip(clipId) {
    const next = new URLSearchParams(params)
    next.set('clip', String(clipId))
    setParams(next, { preventScrollReset: true })
  }

  function showVideo(clip) {
    if (clip.id !== selected?.id) selectClip(clip.id)
    videoSection.current?.focus({ preventScroll: true })
    videoSection.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <article className={s.details} data-wide={Boolean(movie.backdrop_url)}>
      <MovieHeader movie={movie} backdropUrl={movie.backdrop_url}>
        {mainVideo && (
          <Button variant="accent" onClick={() => showVideo(isSeries && episodeIndex >= 0 ? selected : mainVideo)}>
            <Play size={17} aria-hidden="true" />
            {t(isSeries ? 'playback.watchEpisode' : 'play')}
          </Button>
        )}
        {trailer && (
          <Button variant={mainVideo ? 'primary' : 'accent'} onClick={() => showVideo(trailer)}>
            <Play size={17} aria-hidden="true" />
            {t('playback.watchTrailer')}
          </Button>
        )}
        {selected && <WatchTogetherButton key={selected.id} clip={selected} />}
      </MovieHeader>

      <section ref={videoSection} id="movie-clips" className={s.section} aria-labelledby="clips-heading" tabIndex={-1}>
        <h2 id="clips-heading">{t(isSeries && (episodes.length || !selected) ? 'playback.episodes' : 'playback.videos')}</h2>
        {selected ? (
          <div className={s.watch} data-playlist={showPlaylist}>
            <div className={s.current}>
              <ClipPlayback key={selected.id} clip={selected} />
              <div className={s.clipTitle}>
                <div className={s.clipName} aria-live="polite">
                  {episodeLabel(selected) && <small>{episodeLabel(selected)}</small>}
                  <h3>{selected.title}</h3>
                </div>
                <small>{clock(selected.duration_seconds)}</small>
              </div>
              {(previousEpisode || nextEpisode) && (
                <nav className={s.episodeNav} aria-label={t('playback.episodes')}>
                  <Button disabled={!previousEpisode} onClick={() => selectClip(previousEpisode.id)}>
                    <ChevronLeft size={17} aria-hidden="true" />
                    {t('playback.previousEpisode')}
                  </Button>
                  <Button disabled={!nextEpisode} onClick={() => selectClip(nextEpisode.id)}>
                    {t('playback.nextEpisode')}
                    <ChevronRight size={17} aria-hidden="true" />
                  </Button>
                </nav>
              )}
            </div>
            {showPlaylist && (
              <ul className={s.playlist} aria-label={t(isSeries ? 'playback.episodes' : 'playback.videos')}>
                {movie.clips.map((clip) => {
                  const Icon = clip.premium_only ? Lock : Play
                  const label = episodeLabel(clip)
                  return (
                    <li key={clip.id}>
                      <button
                        type="button"
                        aria-current={selected.id === clip.id ? 'true' : undefined}
                        aria-label={clip.premium_only ? [label, clip.title, 'Premium'].filter(Boolean).join(' · ') : undefined}
                        onClick={() => selectClip(clip.id)}
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span className={s.clipName}>
                          {label && <small>{label}</small>}
                          <span>{clip.title}</span>
                        </span>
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
      {query.data?.kind === 'movie' && <RelatedMovies movieId={query.data.id} />}
    </State>
  )
}
