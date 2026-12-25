import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Clock3, MessageSquare, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData, useSession } from '../Session'
import { Failure, State } from '../components/Common'
import { Button, IconButton } from '../components/ui/Controls'
import { clock } from '../api/utils'
import { ClipPlayback } from './Player'
import RoomInvitation from './RoomInvitation'
import { RelatedMovies } from './ForYou'
import { roomPosition, useWatchRoom } from './useWatchRoom'
import s from './WatchTogether.module.css'

const reactions = [
  ['😮', 'surprise'],
  ['👏', 'applause'],
  ['❤️', 'love'],
]

function RoomChat({ room, user, openMoment, readMoment, canTag }) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const [pending, setPending] = useState(null)
  const [attachTime, setAttachTime] = useState(false)
  const log = useRef(null)
  const atBottom = useRef(true)
  const connected = room.connection === 'ready'
  const latest = room.messages.at(-1)?.id

  useEffect(() => {
    if (atBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [latest])

  useEffect(() => {
    if (!pending) return
    const delivered = room.messages.some((entry) =>
      entry.id > pending.after && entry.authorId === user.id && entry.text === pending.text
      && (entry.videoSeconds ?? null) === pending.videoSeconds,
    )
    if (delivered && pending.clearDraft) setText((draft) => draft.trim() === pending.text ? '' : draft)
    if (delivered || room.chatError || !connected) setPending(null)
  }, [pending, room.messages, room.chatError, connected, user.id])

  function send(event) {
    event.preventDefault()
    sendMessage(text.trim(), attachTime, true)
  }

  function sendMessage(message, tagged, clearDraft = false) {
    if (!message || pending) return
    const videoSeconds = tagged ? readMoment() : null
    if (tagged && videoSeconds === null) return
    room.setChatError('')
    if (room.send({ type: 'chat', text: message, video_seconds: videoSeconds })) {
      setPending({ text: message, videoSeconds, after: latest ?? 0, clearDraft })
    }
  }

  return (
    <section className={s.chat} aria-labelledby="room-chat">
      <h2 id="room-chat"><MessageSquare size={19} aria-hidden="true" />{t('watchTogether.chat')}</h2>
      <div
        className={s.messages}
        role="log"
        aria-labelledby="room-chat"
        ref={log}
        tabIndex={0}
        onScroll={({ currentTarget }) => {
          atBottom.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop < 28
        }}
      >
        {!room.messages.length && <p>{t('watchTogether.emptyChat')}</p>}
        {room.messages.map((entry) => (
          <article key={entry.id} className={s.message} data-own={entry.authorId === user.id}>
            <div>
              <strong>{entry.author}</strong>
              <time dateTime={new Date(entry.time * 1000).toISOString()}>
                {new Date(entry.time * 1000).toLocaleTimeString(i18n.resolvedLanguage, { hour: '2-digit', minute: '2-digit' })}
              </time>
            </div>
            <p>{entry.text}</p>
            {entry.videoSeconds != null && (
              <button type="button" className={s.timecode} disabled={!connected}
                aria-label={t('watchTogether.openMoment', { time: clock(entry.videoSeconds) })}
                data-requested={room.state?.replay?.id === entry.id}
                onClick={() => openMoment({ id: entry.id, position: entry.videoSeconds })}>
                <Clock3 size={14} aria-hidden="true" />{clock(entry.videoSeconds)}
              </button>
            )}
          </article>
        ))}
      </div>
      {room.chatError && <p role="alert">{t('watchTogether.' + room.chatError)}</p>}
      <div className={s.reactions} role="group" aria-label={t('watchTogether.reactions')}>
        {reactions.map(([emoji, name]) => (
          <IconButton key={name} label={t('watchTogether.' + name)} disabled={!connected || !canTag || Boolean(pending)}
            onClick={() => sendMessage(emoji, true)}>
            <span aria-hidden="true">{emoji}</span>
          </IconButton>
        ))}
      </div>
      <form className={s.composer} onSubmit={send}>
        <IconButton label={t('watchTogether.attachTime')} aria-pressed={attachTime}
          disabled={!canTag} onClick={() => setAttachTime((value) => !value)}>
          <Clock3 size={18} aria-hidden="true" />
        </IconButton>
        <input
          aria-label={t('watchTogether.message')}
          placeholder={t('watchTogether.message')}
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="accent" disabled={!connected || Boolean(pending) || !text.trim() || (attachTime && !canTag)}>{t('send')}</Button>
      </form>
    </section>
  )
}

function Room({ roomId }) {
  const { t } = useTranslation()
  const { user, call } = useSession()
  const navigate = useNavigate()
  const room = useWatchRoom(roomId)
  const videoRef = useRef(null)
  const [seek, setSeek] = useState(null)
  const connected = room.connection === 'ready'
  const clipId = room.state?.clipId
  const host = room.state?.hostId === user.id
  const clip = useData('clips/' + encodeURIComponent(clipId ?? ''), undefined, Boolean(clipId))
  const movieId = clip.data?.movie_id
  const movie = useData('movies/' + encodeURIComponent(movieId ?? ''), undefined, Boolean(movieId))
  const back = movieId ? (movie.data?.kind === 'series' ? '/series/' : '/movies/') + movieId : '/movies'
  const close = useMutation({
    mutationFn: () => call('rooms/' + roomId, { method: 'DELETE' }),
    onSuccess: () => navigate(back),
  })
  const opening = room.connection === 'connecting' || room.connection === 'reconnecting'
  const terminal = !opening && !connected

  function readMoment() {
    if (!clip.data || !room.state) return null
    const video = videoRef.current
    const current = video?.readyState ? video.currentTime : roomPosition(room.state, clip.data.duration_seconds)
    return Math.floor(Math.min(clip.data.duration_seconds, current))
  }

  function openMoment(moment) {
    if (!connected) return
    if (host) setSeek(moment)
    else room.send({ type: 'replay', message_id: moment.id })
  }

  function seekApplied(moment) {
    if (room.state.replay?.id === moment.id) {
      room.send({ type: 'dismiss_replay', message_id: moment.id })
    }
    setSeek((current) => current === moment ? null : current)
  }

  return (
    <article className={s.room}>
      <Link className={s.back} to={back}><ArrowLeft size={16} aria-hidden="true" />{t('watchTogether.back')}</Link>
      <header className={s.header}>
        <div>
          <p className={s.label}><UsersRound size={18} aria-hidden="true" />{t('watchTogether.title')}</p>
          <h1>{movie.data?.title || clip.data?.title || t('watchTogether.room')}</h1>
        </div>
        <span className={s.status} data-connected={connected} role="status">
          {t('watchTogether.' + room.connection)}
        </span>
      </header>
      {terminal ? (
        <div className={s.notice}><p>{t('watchTogether.' + room.connection + 'Detail')}</p></div>
      ) : (
        <>
          {host && (
            <RoomInvitation roomId={roomId} state={room.state} connected={connected} />
          )}
          {room.state ? (
            <div className={s.layout}>
              <section className={s.viewer} aria-label={t('watchTogether.video')}>
                <State query={clip}>
                  {clip.data && (
                    <ClipPlayback key={clipId} clip={clip.data} room={{
                      state: room.state, connectionId: room.connectionId, connected, host, send: room.send,
                      videoRef, seek, seekApplied,
                    }} />
                  )}
                </State>
                <div className={s.participants}>
                  <span><UsersRound size={17} aria-hidden="true" />{room.state.hostName} · {t('watchTogether.host')}</span>
                  <span>{room.state.guestName || t('watchTogether.waitingGuest')}</span>
                  {host && <Button disabled={close.isPending} onClick={() => close.mutate()}>{t('watchTogether.end')}</Button>}
                </div>
                {room.state.replay && (
                  <div className={s.replay}>
                    <p role="status">{t(host ? 'watchTogether.replayAsked' : 'watchTogether.replayPending', {
                      time: clock(room.state.replay.position),
                    })}</p>
                    {host && <>
                      <Button variant="accent" disabled={!connected} onClick={() => openMoment(room.state.replay)}>
                        {t('watchTogether.jump')}
                      </Button>
                      <Button disabled={!connected} onClick={() =>
                        room.send({ type: 'dismiss_replay', message_id: room.state.replay.id })
                      }>{t('close')}</Button>
                    </>}
                  </div>
                )}
                <Failure error={close.error} />
              </section>
              <RoomChat room={room} user={user} openMoment={openMoment} readMoment={readMoment} canTag={Boolean(clip.data)} />
            </div>
          ) : <div className="skeleton" role="status">{t('loading')}</div>}
        </>
      )}
      {connected && room.state?.guestName && <RelatedMovies roomId={roomId} />}
    </article>
  )
}

export default function WatchTogether() {
  const { roomId } = useParams()
  return <Room key={roomId} roomId={roomId} />
}
