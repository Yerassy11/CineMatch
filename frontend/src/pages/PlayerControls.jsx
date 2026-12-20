import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  PictureInPicture2,
  LoaderCircle,
  Settings2,
} from 'lucide-react'
import { clock } from '../api/utils'
import s from './Player.module.css'

function Control({ label, icon: Icon, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      <Icon size={19} aria-hidden="true" />
    </button>
  )
}

export default function PlayerControls({
  children,
  videoRef,
  clip,
  ready,
  loading,
  play,
  stop,
  seekBy,
  room,
  blocked,
}) {
  const { t } = useTranslation()
  const screen = useRef(null)
  const timer = useRef()
  const [keyboard, setKeyboard] = useState(false)
  const [idle, setIdle] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [full, setFull] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(clip.duration_seconds)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [pip, setPip] = useState(false)
  const [qualityOpen, setQualityOpen] = useState(false)
  const qualityId = useId()
  const guest = room && !room.host
  const canControl = ready && (!room || (room.host && room.connected))
  const canStart = canControl || (guest && room.connected && blocked && room.state?.playing)

  function wake() {
    clearTimeout(timer.current)
    setIdle(false)
    timer.current = setTimeout(() => setIdle(true), 3000)
  }

  useEffect(() => {
    const v = videoRef.current
    if (!ready || !v) return
    const update = () => {
      setTime(v.currentTime)
      if (Number.isFinite(v.duration)) setDuration(v.duration)
      setPlaying(!v.paused)
      setMuted(v.muted || !v.volume)
      setVolume(v.volume)
      setSpeed(v.playbackRate)
      setFull(document.fullscreenElement === screen.current)
      setPip(document.pictureInPictureElement === v)
    }
    const events = [
      'play',
      'pause',
      'timeupdate',
      'durationchange',
      'volumechange',
      'ratechange',
      'enterpictureinpicture',
      'leavepictureinpicture',
    ]
    events.forEach((event) => v.addEventListener(event, update))
    document.addEventListener('fullscreenchange', update)
    v.addEventListener('play', wake)
    update()
    return () => {
      events.forEach((event) => v.removeEventListener(event, update))
      document.removeEventListener('fullscreenchange', update)
      v.removeEventListener('play', wake)
    }
  }, [ready, videoRef])
  useEffect(() => () => clearTimeout(timer.current), [])

  function toggle() {
    if (!canStart) return
    const v = videoRef.current
    if (v.paused) play()
    else if (canControl) v.pause()
  }
  function mute() {
    const v = videoRef.current
    if (!v.volume) v.volume = 1
    v.muted = !muted
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (screen.current.requestFullscreen) await screen.current.requestFullscreen()
      else videoRef.current.webkitEnterFullscreen?.()
    } catch {
      videoRef.current?.webkitEnterFullscreen?.()
    }
  }
  async function picture() {
    try {
      if (pip) await document.exitPictureInPicture()
      else await videoRef.current.requestPictureInPicture()
    } catch {
      wake()
    }
  }
  function shortcut(e) {
    if (
      !ready ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest('input,textarea,select,[contenteditable=true]')
    )
      return
    if (e.code === 'Space' && e.target.closest('button')) return
    const action = {
      ' ': toggle,
      ArrowLeft: () => canControl && seekBy(-10),
      ArrowRight: () => canControl && seekBy(10),
      m: mute,
      f: fullscreen,
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!action) return
    e.preventDefault()
    wake()
    action()
  }
  const hide = idle && playing && !loading && !keyboard && !qualityOpen
  return (
    <div
      className={s.screen}
      ref={screen}
      tabIndex={0}
      role="group"
      aria-label={t('playback.controls')}
      data-idle={hide}
      onKeyDown={shortcut}
      onPointerMove={wake}
      onFocus={(e) => {
        setKeyboard(e.target !== screen.current && e.target.matches(':focus-visible'))
        wake()
      }}
      onBlur={() => setKeyboard(false)}
      onPointerDown={wake}
      onClick={(e) => {
        if (e.target === videoRef.current) {
          screen.current.focus({ preventScroll: true })
          toggle()
        }
      }}
    >
      {children}
      {loading ? (
        <span className={s.loading} role="status">
          <LoaderCircle />
          {t('loading')}
        </span>
      ) : (
        !playing &&
        canStart && (
          <Control
            className={s.center}
            icon={Play}
            label={t(guest ? 'watchTogether.enablePlayback' : 'play')}
            onClick={() => {
              screen.current.focus({ preventScroll: true })
              toggle()
            }}
          />
        )
      )}
      {ready && (
        <div className={s.deck}>
          <input
            type="range"
            aria-label={t('cinema.seek')}
            min="0"
            max={duration}
            value={time}
            step="0.1"
            disabled={!canControl}
            aria-valuetext={clock(Math.floor(time))}
            style={{ '--played': (100 * time) / duration + '%' }}
            onChange={(e) => seekBy(Number(e.target.value) - videoRef.current.currentTime)}
          />
          <div className={s.toolbar}>
            {guest ? (
              <small>{t('watchTogether.hostControls')}</small>
            ) : (
              <>
                <Control
                  disabled={!canControl}
                  icon={playing ? Pause : Play}
                  label={t(playing ? 'cinema.pause' : 'play')}
                  onClick={toggle}
                />
                <Control
                  disabled={!canControl}
                  icon={RotateCcw}
                  label={t('playback.back')}
                  onClick={() => seekBy(-10)}
                />
                <Control
                  disabled={!canControl}
                  icon={RotateCw}
                  label={t('playback.forward')}
                  onClick={() => seekBy(10)}
                />
                <Control
                  disabled={!canControl}
                  icon={Square}
                  label={t('playback.stop')}
                  onClick={stop}
                />
              </>
            )}
            <span>
              {clock(Math.floor(time))} / {clock(Math.floor(duration))}
            </span>
            <Control
              icon={muted ? VolumeX : Volume2}
              label={t(muted ? 'watchTogether.unmute' : 'watchTogether.mute')}
              onClick={mute}
            />
            <input
              type="range"
              aria-label={t('cinema.volume')}
              min="0"
              max="1"
              step=".01"
              value={muted ? 0 : volume}
              onChange={(e) => {
                videoRef.current.volume = Number(e.target.value)
                videoRef.current.muted = false
              }}
            />
            {!room && (
              <select
                value={speed}
                aria-label={t('cinema.speed')}
                onChange={(e) => (videoRef.current.playbackRate = Number(e.target.value))}
              >
                {[0.5, 1, 1.25, 1.5, 2].map((rate) => (
                  <option value={rate} key={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
            )}
            <div className={s.quality} onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setQualityOpen(false)
            }} onKeyDown={(e) => {
              if (e.key === 'Escape' && qualityOpen) {
                e.stopPropagation()
                setQualityOpen(false)
              }
            }}>
              <Control icon={Settings2} label={t('cinema.quality')} aria-expanded={qualityOpen}
                aria-controls={qualityOpen ? qualityId : undefined}
                onClick={() => setQualityOpen((value) => !value)} />
              {qualityOpen && (
                <div className={s.qualityPanel} id={qualityId}>
                  <strong>{t('cinema.quality')}</strong>
                  <div className={s.qualityOptions}>
                    {[360, 480, 720, 1080].map((height) => (
                      <button key={height} type="button" disabled>{height}p</button>
                    ))}
                  </div>
                  <small>{t('cinema.qualityUnavailable')}</small>
                </div>
              )}
            </div>
            {document.pictureInPictureEnabled && videoRef.current?.requestPictureInPicture && (
              <Control
                icon={PictureInPicture2}
                label={t('cinema.pip')}
                aria-pressed={pip}
                onClick={picture}
              />
            )}
            {(document.fullscreenEnabled || videoRef.current?.webkitEnterFullscreen) && (
              <Control
                icon={full ? Minimize : Maximize}
                label={t(full ? 'cinema.exit' : 'watchTogether.fullscreen')}
                onClick={fullscreen}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
