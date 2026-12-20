import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Check, Link2, MessageSquare, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useData, useSession } from '../Session'
import { Failure, State } from '../components/Common'
import { Button } from '../components/ui/Controls'
import { ClipPlayback } from './Player'
import { useWatchRoom } from './useWatchRoom'
import s from './WatchTogether.module.css'

export function WatchTogetherButton({ clip }) {
  const { call, user } = useSession()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const create = useMutation({
    mutationFn: () => call('rooms', { method: 'POST', body: { clip_id: clip.id } }),
    onSuccess: ({ id }) => navigate('/rooms/' + id),
  })
  return (
    <div>
      <Button disabled={create.isPending} onClick={() => {
        if (user) create.mutate()
        else navigate('/login', { state: { from: pathname + search } })
      }}>
        <UsersRound size={17} aria-hidden="true" />
        {t('watchTogether.title')}
      </Button>
      <Failure error={create.error} />
    </div>
  )
}

function RoomChat({ room, user }) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const [pending, setPending] = useState(null)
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
      entry.id > pending.after && entry.authorId === user.id && entry.text === pending.text,
    )
    if (delivered) setText((draft) => draft.trim() === pending.text ? '' : draft)
    if (delivered || room.chatError || !connected) setPending(null)
  }, [pending, room.messages, room.chatError, connected, user.id])

  function send(event) {
    event.preventDefault()
    const message = text.trim()
    if (!message || pending) return
    room.setChatError('')
    if (room.send({ type: 'chat', text: message })) setPending({ text: message, after: latest ?? 0 })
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
          </article>
        ))}
      </div>
      {room.chatError && <p role="alert">{t('watchTogether.' + room.chatError)}</p>}
      <form className={s.composer} onSubmit={send}>
        <input
          aria-label={t('watchTogether.message')}
          placeholder={t('watchTogether.message')}
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="accent" disabled={!connected || Boolean(pending) || !text.trim()}>{t('send')}</Button>
      </form>
    </section>
  )
}

function Room({ roomId }) {
  const { t } = useTranslation()
  const { user, call } = useSession()
  const navigate = useNavigate()
  const room = useWatchRoom(roomId)
  const [copied, setCopied] = useState(false)
  const invite = useRef(null)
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.current.value)
      setCopied(true)
    } catch {
      invite.current.focus()
      invite.current.select()
    }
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
            <div className={s.invite}>
              <label htmlFor="room-invite">{t('watchTogether.invite')}</label>
              <input id="room-invite" ref={invite} value={location.href} readOnly onFocus={(event) => event.currentTarget.select()} />
              <Button onClick={copy}>
                {copied ? <Check size={17} aria-hidden="true" /> : <Link2 size={17} aria-hidden="true" />}
                {t(copied ? 'watchTogether.copied' : 'watchTogether.copy')}
              </Button>
              {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && (
                <small className={s.inviteHint}>{t('watchTogether.localInvite')}</small>
              )}
            </div>
          )}
          {room.state ? (
            <div className={s.layout}>
              <section className={s.viewer} aria-label={t('watchTogether.video')}>
                <State query={clip}>
                  {clip.data && (
                    <ClipPlayback key={clipId} clip={clip.data} room={{
                      state: room.state, connectionId: room.connectionId, connected, host, send: room.send,
                    }} />
                  )}
                </State>
                <div className={s.participants}>
                  <span><UsersRound size={17} aria-hidden="true" />{room.state.hostName} · {t('watchTogether.host')}</span>
                  <span>{room.state.guestName || t('watchTogether.waitingGuest')}</span>
                  {host && <Button disabled={close.isPending} onClick={() => close.mutate()}>{t('watchTogether.end')}</Button>}
                </div>
                <Failure error={close.error} />
              </section>
              <RoomChat room={room} user={user} />
            </div>
          ) : <div className="skeleton" role="status">{t('loading')}</div>}
        </>
      )}
    </article>
  )
}

export default function WatchTogether() {
  const { roomId } = useParams()
  return <Room key={roomId} roomId={roomId} />
}
