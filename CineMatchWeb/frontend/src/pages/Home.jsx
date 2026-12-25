import { useEffect, useRef, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useData, useLibrary, useSession } from '../Session'
import { State } from '../components/Common'
import { History, MovieCard, Save } from '../components/Movies'
import { Button, IconButton } from '../components/ui/Controls'
import { Genres } from './Catalog'
import WatchTogetherButton from '../components/WatchTogetherButton'
import s from './Home.module.css'

const features = [
  ['Good Will Hunting', 1997],
  ['Big Buck Bunny', 2008, 'big-buck-bunny'],
  ['Sintel', 2010, 'sintel'],
  ['Mary Queen of Scots', 2018, 'mary-queen-of-scots'],
  ['Interstellar', 2014, 'interstellar'],
]

function useFeatures() {
  const { call } = useSession()
  return useQuery({
    queryKey: ['featured', 'en'],
    staleTime: 300000,
    queryFn: async ({ signal }) => {
      const results = await Promise.all(
        features.map(async ([q, year, image]) => {
          const { movies } = await call('search', { lang: 'en', params: { q }, signal })
          const match = movies.find(
            (m) => m.kind === 'movie' && m.title === q && m.release_year === year,
          )
          return match && { id: match.id, image: image && '/backdrops/' + image + '.webp' }
        }),
      )
      return results.filter(Boolean)
    },
  })
}

function Carousel({ slides }) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [paused, setPaused] = useState(false)
  const [touching, setTouching] = useState(false)
  const touch = useRef(0)
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const count = slides.length
  const current = index % count
  const { call, lang } = useSession()
  const details = useQueries({
    queries: slides.map(({ id }) => ({
      queryKey: ['movies/' + id, lang, undefined],
      queryFn: ({ signal }) => call('movies/' + id, { lang, signal }),
    })),
  })
  const query = details[current]
  const movie = query.data
  const clip = movie?.clips.find((c) => !c.is_trailer) || movie?.clips[0]
  const move = (delta) => setIndex((i) => (i + count + delta) % count)

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!movie || hover || focus || paused || touching || reduced || count < 2) return
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), 6000)
    return () => clearTimeout(timer)
  }, [index, movie, hover, focus, paused, touching, reduced, count])

  return (
    <section
      className={s.hero}
      aria-label={t('cinema.featured')}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setHover(true)
      }}
      onPointerLeave={() => setHover(false)}
      onFocus={(e) => setFocus(e.target.matches(':focus-visible'))}
      onBlur={() => setFocus(false)}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX
        setTouching(true)
      }}
      onTouchCancel={() => setTouching(false)}
      onTouchEnd={(e) => {
        setTouching(false)
        const delta = touch.current - e.changedTouches[0].clientX
        if (Math.abs(delta) > 50) move(Math.sign(delta))
      }}
    >
      {slides.map(({ id, image }, i) => {
        const fallback = details[i].data?.backdrop_url
        return (
          (image || fallback) && (
            <img
              key={id}
              className={s.art}
              data-active={current === i}
              src={image || fallback}
              alt=""
              fetchPriority={i === current ? 'high' : 'low'}
              onError={(e) => {
                if (fallback && !e.currentTarget.src.endsWith(fallback))
                  e.currentTarget.src = fallback
                else e.currentTarget.hidden = true
              }}
            />
          )
        )
      })}
      <State query={query}>
        {movie && (
          <div className={s.slide} key={movie.id}>
            <div className={s.copy}>
              <div className={s.meta}>
                <span>{movie.genre.name}</span> <span>{movie.release_year}</span>
              </div>
              <h2>{movie.title}</h2>
              {movie.creator && (
                <small>
                  {t('movieCredits.director')} · {movie.creator}
                </small>
              )}
              <p>{movie.description}</p>
              <div className={s.actions}>
                <Button as={Link} to={clip ? '/watch/' + clip.id : '/movies/' + movie.id}>
                  {clip ? <Play size={17} fill="currentColor" /> : <ArrowRight size={17} />}
                  {t(clip ? 'play' : 'movie')}
                </Button>
                {clip && <WatchTogetherButton key={clip.id} clip={clip} />}
                <Save id={movie.id} />
              </div>
            </div>
          </div>
        )}
      </State>
      <div className={s.controls}>
        {slides.map(({ id }, i) => (
          <button
            key={id}
            aria-current={current === i}
            aria-label={t('cinema.featured') + ' ' + (i + 1)}
            onClick={() => setIndex(i)}
          />
        ))}

        {!reduced && (
          <IconButton
            label={t(paused ? 'cinema.resume' : 'cinema.pause')}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </IconButton>
        )}
        <IconButton className={s.prev} label={t('prev')} onClick={() => move(-1)}>
          <ChevronLeft />
        </IconButton>
        <IconButton className={s.next} label={t('next')} onClick={() => move(1)}>
          <ChevronRight />
        </IconButton>
      </div>
    </section>
  )
}

function Shelf({ title, path, items }) {
  const { t } = useTranslation()
  if (!items.length) return null
  return (
    <section className={s.shelf}>
      <div className="row">
        <h2>{t(title)}</h2>
        <Link className="right" to={path}>
          {t('cinema.view')} <ArrowRight size={16} />
        </Link>
      </div>
      <div className={s.rail}>
        {items.map((movie) => (
          <MovieCard key={movie.id} movie={movie} />
        ))}
      </div>
    </section>
  )
}

export default function Home() {
  const { t } = useTranslation()
  const { user } = useSession()
  const recommendations = useLibrary('recommendations')
  const features = useFeatures()
  const movies = useData('movies', { kind: 'movie', limit: 24 })
  const series = useData('movies', { kind: 'series', limit: 12 })
  const genres = useData('genres')
  const picks = (movies.data || [])
    .filter((m) => !features.data?.some((f) => f.id === m.id))
    .slice(0, 6)
  return (
    <div className={s.home}>
      <div className={s.intro}>
        <h1 className={s.tagline}>{t('cinema.homeTagline')}</h1>
        <State query={features}>
          {!!features.data?.length && <Carousel slides={features.data} />}
        </State>
      </div>
      {user && <History partial />}
      {!!recommendations.data?.movies.length && (
        <Shelf title={recommendations.data.mode === 'popular' ? 'cinema.popular' : 'cinema.forYou'}
          path="/movies" items={recommendations.data.movies} />
      )}
      <State query={movies}>
        <Shelf title="cinema.selection" path="/movies" items={picks} />
        <Shelf
          title="films"
          path="/movies"
          items={(movies.data || []).filter((m) => !picks.includes(m))}
        />
      </State>
      <State query={series}>
        <Shelf title="series" path="/series" items={series.data || []} />
      </State>
      <section className={s.shelf}>
        <h2>{t('cinema.genres')}</h2>
        <State query={genres}>
          <Genres items={genres.data} />
        </State>
      </section>
    </div>
  )
}
