import { useState } from 'react'
import { Bell, BellRing, Check, CheckCheck, ChevronRight, Clapperboard, UserPlus, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import { useData, useWrite } from '../Session'
import { Failure, State } from '../components/Common'
import { Button, IconButton } from '../components/ui/Controls'
import s from './Notifications.module.css'

const path = 'me/notifications'
const unreadPath = path + '/unread'
const refreshInterval = 5000
const pageSize = 16

function useUnread() {
  return useData(unreadPath, undefined, true, { staleTime: 0, refetchInterval: refreshInterval })
}

export function NotificationBell() {
  const { t } = useTranslation()
  const unread = useUnread()
  const count = unread.data?.count ?? 0
  const label = count ? t('notifications.unread', { count }) : t('notifications.title')
  return (
    <NavLink className={s.bell} to="/notifications" aria-label={label} title={label}>
      {count ? <BellRing size={19} aria-hidden="true" /> : <Bell size={19} aria-hidden="true" />}
      {count > 0 && <span className={s.count} aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </NavLink>
  )
}

function Notice({ item, mark, marking }) {
  const { t, i18n } = useTranslation()
  const isRequest = item.kind === 'friend_request'
  const isInvite = item.kind === 'room_invite'
  const target = isInvite ? '/rooms/' + item.room_id
    : isRequest && !item.resolved ? '/friends?tab=incoming' : '/friends?tab=friends'
  const date = new Date(item.created_at)
  const Icon = isInvite ? Clapperboard : isRequest ? UserPlus : UsersRound
  return (
    <li className={s.item} data-unread={item.read_at === null}>
      <Link className={s.noticeLink} to={target} onClick={() => {
        if (!item.read_at) mark(item.id)
      }}>
        <span className={s.icon}><Icon size={19} aria-hidden="true" /></span>
        <span className={s.text}>
          <strong>{t('notifications.' + item.kind, { name: item.actor_name })}</strong>
          <time dateTime={item.created_at}>
            {date.toLocaleString(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        </span>
        <ChevronRight size={17} className={s.arrow} aria-hidden="true" />
      </Link>
      {!item.read_at && <IconButton label={t('notifications.markRead')} disabled={marking}
        onClick={() => mark(item.id)}>
        <Check size={18} aria-hidden="true" />
      </IconButton>}
    </li>
  )
}

export default function Notifications() {
  const { t } = useTranslation()
  const [history, setHistory] = useState([])
  const before = history.at(-1)
  const unread = useUnread()
  const list = useData(path, { limit: pageSize + 1, before }, true, {
    staleTime: 0,
    refetchInterval: before ? false : refreshInterval,
  })
  const write = useWrite(path, unreadPath)
  const items = list.data?.slice(0, pageSize) ?? []
  const more = (list.data?.length ?? 0) > pageSize
  const mark = (id) => write.mutate({ path: path + '/' + id + '/read' })
  return (
    <section className={s.page}>
      <header className={s.header}>
        <div>
          <h1>{t('notifications.title')}</h1>
          {unread.data && <p role="status">{t('notifications.unread', { count: unread.data.count })}</p>}
        </div>
        <Button disabled={write.isPending || !unread.data?.count} onClick={() => write.mutate({ path: path + '/read-all' })}>
          <CheckCheck size={18} aria-hidden="true" />{t('notifications.readAll')}
        </Button>
      </header>
      <Failure error={write.error} />
      <State query={list}>
        {items.length ? (
          <ul className={s.list} aria-label={t('notifications.title')}>
            {items.map((item) => <Notice key={item.id} item={item} mark={mark} marking={write.isPending} />)}
          </ul>
        ) : (
          <div className={s.empty}><Bell size={26} aria-hidden="true" /><p>{t('notifications.empty')}</p></div>
        )}
      </State>
      {(history.length > 0 || more) && (
        <div className={s.pagination}>
          <Button disabled={!history.length} onClick={() => setHistory((pages) => pages.slice(0, -1))}>{t('prev')}</Button>
          <Button disabled={!more} onClick={() => setHistory((pages) => [...pages, items.at(-1).id])}>{t('next')}</Button>
        </div>
      )}
    </section>
  )
}
