import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useData, useSession, useLibrary } from '../Session'
import { State, Failure } from '../components/Common'
import { Button } from '../components/ui/Controls'
import { active, position } from '../api/utils'
function Video({ clip, start }) {
  const { call, user } = useSession(),
    { t } = useTranslation(),
    cache = useQueryClient()
  const [url, setUrl] = useState(clip.premium_only ? '' : clip.stream_url)
  const [error, fail] = useState(false),
    [loading, load] = useState(true),
    [saveError, warn] = useState()
  const last = useRef(0),
    queue = useRef(Promise.resolve())
  useEffect(() => {
    if (!clip.premium_only) return
    const controller = new AbortController()
    let blob
    call(clip.stream_url.slice('/api/v1/'.length), {
      signal: controller.signal,
      binary: true,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          blob = URL.createObjectURL(data)
          setUrl(blob)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => {
      controller.abort()
      if (blob) URL.revokeObjectURL(blob)
    }
  }, [clip.id, clip.premium_only])
  function save(video, end = false) {
    if (!user || !video.readyState) return
    last.current = Date.now()
    const position_seconds = position(
      video.currentTime,
      clip.duration_seconds,
      end,
    )
    queue.current = queue.current
      .then(() =>
        call('me/progress/' + clip.id, {
          method: 'PUT',
          body: { position_seconds },
        }),
      )
      .then(() => {
        warn(null)
        cache.invalidateQueries({
          queryKey: ['me/progress'],
          refetchType: 'none',
        })
        cache.invalidateQueries({ queryKey: ['me/profile-overview'], refetchType: 'none' })
      })
      .catch(warn)
  }
  return (
    <>
      {error ? (
        <p role="alert">{t('media')}</p>
      ) : (
        <>
          {loading && <small>{t('loading')}</small>}
          {url && (
            <video
              controls
              playsInline
              src={url}
              onError={() => fail(true)}
              onWaiting={() => load(true)}
              onLoadedData={() => load(false)}
              onCanPlay={() => load(false)}
              onLoadedMetadata={(e) => {
                if (start)
                  e.target.currentTime = Math.min(start, e.target.duration)
                last.current = Date.now()
              }}
              onTimeUpdate={(e) => {
                if (!e.target.paused && Date.now() - last.current >= 8000)
                  save(e.target)
              }}
              onPause={(e) => {
                if (!e.target.ended) save(e.target)
              }}
              onEnded={(e) => save(e.target, true)}
            />
          )}
        </>
      )}
      <Failure error={saveError} />
    </>
  )
}
function Access({ clip }) {
  const { user } = useSession(),
    { t } = useTranslation(),
    { pathname } = useLocation()
  const sub = useData(
      'me/subscription',
      undefined,
      !!user && user.role !== 'admin' && clip.premium_only,
    ),
    p = useLibrary('progress')
  if (clip.premium_only && user?.role !== 'admin') {
    if (user && !sub.data) return <State query={sub} />
    if (!active(sub.data))
      return (
        <Button
          as={Link}
          state={{ from: pathname }}
          to={
            user
              ? '/subscription?from=' + encodeURIComponent(pathname)
              : '/login'
          }
        >
          {user ? t('activate') : t('login')}
        </Button>
      )
  }
  if (user && p.isPending) return <State query={p} />
  const saved = p.data?.find((x) => x.clip.id === clip.id && !x.completed)
  return (
    <>
      <Failure error={p.error} />
      <Video key={user?.id} clip={clip} start={saved?.position_seconds} />
    </>
  )
}
export default function Player() {
  const { clipId } = useParams(),
    q = useData('clips/' + encodeURIComponent(clipId)),
    { t } = useTranslation()
  return (
    <State query={q}>
      {q.data && (
        <>
          <h1>{q.data.title}</h1>
          <Access key={clipId} clip={q.data} />
          <Link to={'/movies/' + q.data.movie_id}>{t('movie')} →</Link>
        </>
      )}
    </State>
  )
}
