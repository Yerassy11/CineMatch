import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Copy, Ellipsis, RefreshCw, Search, UserMinus, UsersRound, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Failure, State, ValidatedForm } from '../components/Common'
import { Button, IconButton } from '../components/ui/Controls'
import { useData, useSession, useWrite } from '../Session'
import s from './Friends.module.css'

const friendsPath = 'me/friends'
const requestsPath = 'me/friend-requests'
const pageSize = 20

// The API returns pages without totals. Collect lightweight IDs and names for counts
// and relationship checks, then load profiles only for the displayed cards.
function usePeople(direction) {
  const { call, user, lang } = useSession()
  const path = direction ? requestsPath : friendsPath
  return useQuery({
    queryKey: [path, lang, user.id, direction],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const people = new Map()
      const limit = 100
      for (let offset = 0; ; offset += limit) {
        const page = await call(path, { params: { direction, limit, offset }, lang, signal })
        for (const item of page) people.set(item.id, item)
        if (page.length < limit) return [...people.values()]
      }
    },
  })
}

function Person({ person }) {
  const { data } = useData('profiles/' + person.id)
  const [broken, setBroken] = useState(null)
  const url = data?.avatar_url
  return (
    <Link className={s.person} to={'/profiles/' + person.id}>
      <span className={s.avatar} aria-hidden="true">
        {url && broken !== url ? (
          <img src={url} alt="" onError={() => setBroken(url)} />
        ) : (
          Array.from(person.display_name.trim())[0]?.toUpperCase()
        )}
      </span>
      <span className={s.info}>
        <strong>{person.display_name}</strong>
        <small>#{person.id}</small>
      </span>
    </Link>
  )
}

function CopyId({ id }) {
  const { t } = useTranslation()
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 2500)
    return () => clearTimeout(timer)
  }, [message])

  async function copy() {
    try {
      await navigator.clipboard.writeText(String(id))
      setMessage('social.copied')
    } catch {
      setMessage('social.copyFailed')
    }
  }
  return (
    <div className={s.identity}>
      <span>{t('social.yourId', { id })}</span>
      <IconButton label={t('social.copy')} onClick={copy}>
        {message === 'social.copied' ? <Check size={18} /> : <Copy size={18} />}
      </IconButton>
      <small role="status">{message && t(message)}</small>
    </div>
  )
}

function RequestActions({ request, outgoing, action }) {
  const { t } = useTranslation()
  const path = requestsPath + '/' + request.id
  const label = t(outgoing ? 'social.withdraw' : 'social.decline')
  return (
    <div className={s.actions}>
      {outgoing ? (
        <small>{t('social.pending')}</small>
      ) : (
        <Button
          variant="accent"
          disabled={action.isPending}
          onClick={() => action.mutate({ path: path + '/accept' })}
        >
          {t('social.accept')}
        </Button>
      )}
      <IconButton
        label={label}
        disabled={action.isPending}
        onClick={() => action.mutate({ path, method: 'DELETE' })}
      >
        <X size={18} />
      </IconButton>
    </div>
  )
}

function Lookup({ friends, incoming, outgoing, action }) {
  const { t } = useTranslation()
  const { user } = useSession()
  const [id, setId] = useState('')
  const found = useData('users/' + encodeURIComponent(id), undefined, !!id, { retry: false })
  const person = found.data
  const friend = friends.data?.some((p) => p.id === person?.id)
  const received = incoming.data?.find((r) => r.other_user.id === person?.id)
  const sent = outgoing.data?.some((r) => r.other_user.id === person?.id)

  function find(e) {
    e.preventDefault()
    const value = e.currentTarget.elements.user_id.value.trim()
    action.reset()
    if (value === id) found.refetch()
    else setId(value)
  }

  function resultAction() {
    if (person.id === user.id) return <small>{t('social.thisIsYou')}</small>
    if (friend) return <small>{t('social.already')}</small>
    if (received) return <RequestActions request={received} action={action} />
    if (sent) return <small>{t('social.sent')}</small>
    return (
      <Button
        variant="accent"
        disabled={action.isPending || [friends, incoming, outgoing].some((q) => q.isPending)}
        onClick={() => action.mutate({ path: requestsPath, method: 'POST', body: { user_id: id } })}
      >
        {t('social.sendRequest')}
      </Button>
    )
  }

  return (
    <section className={s.intro}>
      <h2>{t('social.connect')}</h2>
      <p>{t('social.subtitle')}</p>
      <div className={s.lookup}>
        <ValidatedForm onSubmit={find}>
          <Search size={19} aria-hidden="true" />
          <input
            name="user_id"
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            required
            maxLength={19}
            aria-label={t('social.userId')}
            placeholder={t('social.placeholder')}
            onChange={() => setId('')}
          />
          <Button type="submit" disabled={found.isFetching || action.isPending}>
            {t('search')}
          </Button>
        </ValidatedForm>
        <CopyId id={user.id} />
      </div>
      {id && (
        <div aria-live="polite">
          {found.isFetching ? (
            <p>{t('loading')}</p>
          ) : found.error?.status === 404 ? (
            <p>{t('errors.user_not_found')}</p>
          ) : (
            <State query={found}>
              {person && (
                <div className={s.card}>
                  <Person person={person} />
                  {resultAction()}
                </div>
              )}
            </State>
          )}
        </div>
      )}
    </section>
  )
}

function Friend({ person, action }) {
  const { t } = useTranslation()
  const menu = useRef(null)
  function remove() {
    menu.current.open = false
    if (window.confirm(t('social.removeConfirm', { name: person.display_name })))
      action.mutate({ path: friendsPath + '/' + person.id, method: 'DELETE' })
  }
  return (
    <article className={s.friend}>
      <Person person={person} />
      <details
        ref={menu}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            menu.current.open = false
            menu.current.querySelector('summary').focus()
          }
        }}
      >
        <summary aria-label={t('social.options', { name: person.display_name })}>
          <Ellipsis size={19} />
        </summary>
        <button disabled={action.isPending} onClick={remove}>
          <UserMinus size={16} /> {t('social.removeFriend')}
        </button>
      </details>
    </article>
  )
}

function PeopleList({ query, page, onPage, empty, children, className }) {
  const { t } = useTranslation()
  const items = query.data ?? []
  const last = Math.max(0, Math.ceil(items.length / pageSize) - 1)
  const current = Math.min(page, last)
  return (
    <State query={query}>
      {!items.length ? (
        <p className={s.empty}>{t(empty)}</p>
      ) : (
        <div className={className}>
          {items.slice(current * pageSize, (current + 1) * pageSize).map(children)}
        </div>
      )}
      {last > 0 && (
        <div className="row">
          <Button disabled={!current} onClick={() => onPage(current - 1)}>
            {t('prev')}
          </Button>
          <span>
            {current + 1} / {last + 1}
          </span>
          <Button disabled={current === last} onClick={() => onPage(current + 1)}>
            {t('next')}
          </Button>
        </div>
      )}
    </State>
  )
}

export default function Friends() {
  const { t } = useTranslation()
  const friends = usePeople()
  const incoming = usePeople('incoming')
  const outgoing = usePeople('outgoing')
  const action = useWrite(
    friendsPath,
    requestsPath,
    'me/profile-overview',
    'me/notifications',
    'me/notifications/unread',
  )
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const sent = tab === 'outgoing'
  const requests = sent ? outgoing : incoming
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 0
  const lists = [friends, incoming, outgoing]
  const refresh = () => lists.forEach((q) => q.refetch())
  return (
    <div className={s.page}>
      <div className="row">
        <h1>
          <UsersRound aria-hidden="true" />
          {t('friends')}
        </h1>
        <IconButton
          className="right"
          label={t('social.refresh')}
          disabled={lists.some((q) => q.isFetching)}
          onClick={refresh}
        >
          <RefreshCw size={17} />
        </IconButton>
      </div>
      <Lookup {...{ friends, incoming, outgoing, action }} />
      <Failure error={action.error} />
      <section className={s.section}>
        <div className="row">
          <h2>
            {t('social.requests')} {incoming.data && <span>{incoming.data.length}</span>}
          </h2>
          <div className={s.switch} role="group" aria-label={t('social.requests')}>
            {['incoming', 'outgoing'].map((direction) => (
              <button
                key={direction}
                aria-pressed={sent === (direction === 'outgoing')}
                onClick={() => setParams({ tab: direction })}
              >
                {t('social.' + direction)}
              </button>
            ))}
          </div>
        </div>
        <PeopleList
          query={requests}
          className={s.requests}
          page={tab === 'friends' ? 0 : page}
          onPage={(page) => setParams({ tab: sent ? 'outgoing' : 'incoming', page })}
          empty={sent ? 'social.noOutgoing' : 'social.noIncoming'}
        >
          {(request) => (
            <article className={s.card} key={request.id}>
              <Person person={request.other_user} />
              <RequestActions request={request} outgoing={sent} action={action} />
            </article>
          )}
        </PeopleList>
      </section>
      <section className={s.section}>
        <h2>
          {t('social.myFriends')} {friends.data && <span>{friends.data.length}</span>}
        </h2>
        <PeopleList
          query={friends}
          className={s.friends}
          page={tab === 'friends' ? page : 0}
          onPage={(page) => setParams({ tab: 'friends', page })}
          empty="social.noFriends"
        >
          {(person) => <Friend key={person.id} person={person} action={action} />}
        </PeopleList>
      </section>
    </div>
  )
}
