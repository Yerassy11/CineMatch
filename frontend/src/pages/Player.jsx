import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RotateCcw, RotateCw, Square, Lock, Play, Maximize, Volume2, VolumeX } from 'lucide-react'
import { useData, useSession, useLibrary } from '../Session'
import { State, Failure } from '../components/Common'
import { Button } from '../components/ui/Controls'
import { active, position } from '../api/utils'
import { roomPosition } from './useWatchRoom'
import s from './Player.module.css'

function Video({ clip, start, retry, room }) {
  const { call, user } = useSession(),
    { t } = useTranslation(),
    cache = useQueryClient()
  const [url, setUrl] = useState(clip.premium_only ? '' : clip.stream_url)
  const [error, fail] = useState(false),
    [loading, load] = useState(true),
    [ready, setReady] = useState(false),
    [started, setStarted] = useState(false),
    [saveError, warn] = useState()
  const videoRef = useRef(null),
    interacted = useRef(false),
    last = useRef(0),
    queue = useRef(Promise.resolve())
  const restoredConnection = useRef(null)
  const autoplayBlocked = useRef(false)
  const [blocked, setBlocked] = useState(false)
  const [muted, setMuted] = useState(false)
  const roomState = room?.state
  const connectionId = room?.connectionId
  const roomConnected = room?.connected
  const isHost = room?.host
  const guest = Boolean(room && !isHost)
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
  }, [clip.id, clip.premium_only, clip.stream_url])

  useEffect(() => {
    const video = videoRef.current
    if (!roomState && ready && start && video && !interacted.current && video.paused && video.currentTime === 0) {
      video.currentTime = Math.min(start, video.duration)
    }
  }, [ready, start, roomState])

  useEffect(() => {
    const video = videoRef.current
    if (roomState && !roomConnected) video?.pause()
  }, [roomState, roomConnected])

  useEffect(() => {
    const video = videoRef.current
    if (!ready || !video || !roomState || !roomConnected || !Number.isFinite(video.duration)) return
    if (isHost && restoredConnection.current === connectionId) return

    function sync() {
      const target = roomPosition(roomState, video.duration)
      const playing = roomState.playing && target < video.duration
      if (!playing && !video.paused) video.pause()
      if (Math.abs(video.currentTime - target) > (playing ? 1.2 : 0.2) && !video.seeking) {
        video.currentTime = target
      }
      if (playing && video.paused && !autoplayBlocked.current) {
        video.play().catch((error) => {
          if (error.name === 'NotAllowedError') {
            autoplayBlocked.current = true
            setBlocked(true)
          }
        })
      }
    }

    restoredConnection.current = connectionId
    sync()
    if (isHost) return
    const timer = setInterval(sync, 1200)
    return () => clearInterval(timer)
  }, [ready, roomState, roomConnected, isHost, connectionId])

  function publish(video, playing) {
    if (room?.host && room.connected) room.send({ type: 'playback', position: video.currentTime, playing })
  }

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

  function seekBy(seconds) {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration)) return
    interacted.current = true
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + seconds))
    if (video.paused) save(video)
  }

  function stop() {
    const video = videoRef.current
    if (!video) return
    interacted.current = true
    video.pause()
    video.currentTime = 0
    load(false)
    save(video)
    publish(video, false)
  }

  async function play() {
    try {
      const video = videoRef.current
      if (guest && roomState?.playing && video?.readyState) {
        video.currentTime = roomPosition(roomState, video.duration)
      }
      await videoRef.current?.play()
      autoplayBlocked.current = false
      setBlocked(false)
    } catch (playError) {
      if (playError.name !== 'AbortError') fail(true)
    }
  }

  if (error) {
    return (
      <div className={s.message}>
        <p role="alert">{t('media')}</p>
        <Button onClick={retry}>{t('retry')}</Button>
      </div>
    )
  }

  return (
    <>
      <div className={s.screen}>
        {url && (
          <video
            ref={videoRef}
            aria-label={clip.title}
            controls={!room || (isHost && roomConnected)}
            playsInline
            muted={guest && muted}
            preload="metadata"
            src={url}
            onError={() => fail(true)}
            onWaiting={({ currentTarget: video }) => {
              load(true)
              if (!video.paused) publish(video, false)
            }}
            onCanPlay={() => load(false)}
            onLoadedMetadata={() => {
              setReady(true)
              load(false)
            }}
            onPlay={() => {
              interacted.current = true
              setStarted(true)
              last.current = Date.now()
            }}
            onPlaying={({ currentTarget: video }) => publish(video, true)}
            onSeeking={() => { interacted.current = true }}
            onSeeked={({ currentTarget: video }) => publish(video, !video.paused && !video.ended)}
            onRateChange={({ currentTarget: video }) => {
              if (room && video.playbackRate !== 1) video.playbackRate = 1
            }}
            onTimeUpdate={({ currentTarget: video }) => {
              if (!video.paused && Date.now() - last.current >= 8000) save(video)
            }}
            onPause={({ currentTarget: video }) => {
              load(false)
              if (!video.ended && video.currentTime > 0) save(video)
              publish(video, false)
            }}
            onEnded={({ currentTarget: video }) => {
              save(video, true)
              publish(video, false)
            }}
          />
        )}
        {url && (!room || roomConnected) && ((!guest && (!started || blocked)) || (guest && blocked && roomState.playing)) && (
          <Button variant="accent" className={s.play} onClick={play}>
            <Play size={18} aria-hidden="true" />
            {t(guest ? 'watchTogether.enablePlayback' : 'play')}
          </Button>
        )}
        {loading && (!url || started) && <span className={s.loading} role="status">{t('loading')}</span>}
      </div>
      {guest ? (
        <div className={s.toolbar} role="group" aria-label={t('playback.controls')}>
          <button type="button" disabled={!ready} onClick={() => setMuted((value) => !value)}
            aria-label={t(muted ? 'watchTogether.unmute' : 'watchTogether.mute')}>
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
          <button type="button" disabled={!ready} onClick={() => {
            const video = videoRef.current
            if (video?.requestFullscreen) video.requestFullscreen().catch(() => {})
            else video?.webkitEnterFullscreen?.()
          }} aria-label={t('watchTogether.fullscreen')}>
            <Maximize size={17} aria-hidden="true" />
          </button>
          <small>{t('watchTogether.hostControls')}</small>
        </div>
      ) : (
      <div className={s.toolbar} role="group" aria-label={t('playback.controls')}>
        <button type="button" disabled={!ready || (room && !roomConnected)} onClick={() => seekBy(-5)} aria-label={t('playback.back')} title={t('playback.back')}>
          <RotateCcw size={16} aria-hidden="true" /> −5 {t('playback.seconds')}
        </button>
        <button type="button" disabled={!ready || (room && !roomConnected)} onClick={stop}>
          <Square size={14} fill="currentColor" aria-hidden="true" /> {t('playback.stop')}
        </button>
        <button type="button" disabled={!ready || (room && !roomConnected)} onClick={() => seekBy(5)} aria-label={t('playback.forward')} title={t('playback.forward')}>
          <RotateCw size={16} aria-hidden="true" /> +5 {t('playback.seconds')}
        </button>
      </div>
      )}
      <Failure error={saveError} />
    </>
  )
}
export function ClipPlayback({ clip, room }) {
  const { user } = useSession(),
    { t } = useTranslation(),
    { pathname, search } = useLocation()
  const [attempt, setAttempt] = useState(0)
  const from = pathname + search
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
        <div className={s.message}>
          <Lock size={26} aria-hidden="true" />
          <p>{t('errors.premium_required')}</p>
          <Button
            as={Link}
            state={{ from }}
            to={user ? '/subscription?from=' + encodeURIComponent(from) : '/login'}
          >
            {user ? t('activate') : t('login')}
          </Button>
        </div>
      )
  }
  const saved = p.data?.find((x) => x.clip.id === clip.id && !x.completed)
  return (
    <>
      <Failure error={p.error} />
      <Video
        key={`${user?.id}:${attempt}`}
        clip={clip}
        room={room}
        start={saved?.position_seconds}
        retry={() => setAttempt((value) => value + 1)}
      />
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
          <div className={s.standalone}>
            <ClipPlayback key={clipId} clip={q.data} />
          </div>
          <Link to={'/movies/' + q.data.movie_id + '?clip=' + q.data.id}>{t('movie')} →</Link>
        </>
      )}
    </State>
  )
}
