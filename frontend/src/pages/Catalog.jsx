import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useState, useEffect } from 'react'
import { useData, useSession } from '../Session'
import { Grid, Clips } from '../components/Movies'
import { State, Failure } from '../components/Common'
import { Button, Input } from '../components/ui/Controls'
export function Genres({ items, selected }) {
  const { t } = useTranslation()
  return (
    <div className="row">
      {selected != null && (
        <Link className="chip" aria-current={!selected} to="?">
          {t('all')}
        </Link>
      )}
      {items?.map((g) => (
        <Link
          key={g.id}
          className="chip"
          aria-current={String(g.id) === selected}
          to={(selected == null ? '/movies' : '') + '?genre=' + g.id}
        >
          {g.name}
        </Link>
      ))}
    </div>
  )
}
export function Catalog({ kind }) {
  const { t } = useTranslation(),
    { call, lang } = useSession(),
    [params] = useSearchParams()
  const genre = params.get('genre') || '',
    limit = 24
  const genres = useData('genres')
  const movies = useInfiniteQuery({
    queryKey: ['movies', lang, genre, limit, kind],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      call('movies', {
        lang,
        params: { kind, genre_id: genre || undefined, limit, offset: pageParam },
        signal,
      }),
    getNextPageParam: (last, pages) =>
      last.length === limit ? pages.length * limit : undefined,
  })
  const list = movies.data?.pages.flat() ?? []
  return (
    <>
      <h1>{t(kind === 'series' ? 'series' : 'films')}</h1>
      {!(genres.isError && movies.isError) && (
        <State query={genres}>
          <Genres items={genres.data} selected={genre} />
        </State>
      )}
      {movies.isFetchNextPageError ? (
        <>
          <Grid movies={list} />
          <Failure error={movies.error} retry={movies.fetchNextPage} />
        </>
      ) : (
        <State query={movies}>
          {list.length ? <Grid movies={list} /> : <p>{t(kind === 'series' ? 'seriesEmpty' : 'empty')}</p>}
        </State>
      )}
      {movies.hasNextPage && !movies.isFetchNextPageError && (
        <Button
          disabled={movies.isFetching}
          onClick={() => movies.fetchNextPage()}
        >
          {t('more')}
        </Button>
      )}
    </>
  )
}
export function Search() {
  const [params, set] = useSearchParams(),
    { t } = useTranslation(),
    value = params.get('q') || ''
  const [term, change] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => change(value), 350)
    return () => clearTimeout(id)
  }, [value])
  const ready = value === term && !!value.trim()
  const q = useData('search', { q: value.trim() }, ready),
    r = q.data
  return (
    <>
      <Input
        label={t('search')}
        type="search"
        maxLength={100}
        value={value}
        onChange={(e) => set({ q: e.target.value }, { replace: true })}
      />
      {value.trim() && !ready && t('loading')}
      {ready && (
        <State
          query={q}
          empty={r && !r.movies.length && !r.genres.length && !r.clips.length}
        >
          {!!r?.genres.length && (
            <>
              <h2>{t('genres')}</h2>
              <Genres items={r.genres} />
            </>
          )}
          {!!r?.movies.length && (
            <>
              <h2>{t('movies')}</h2>
              <Grid movies={r.movies} />
            </>
          )}
          {!!r?.clips.length && (
            <>
              <h2>{t('clips')}</h2>
              <Clips clips={r.clips} />
            </>
          )}
        </State>
      )}
    </>
  )
}
