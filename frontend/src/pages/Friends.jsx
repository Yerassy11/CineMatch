import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Failure, State, ValidatedForm } from '../components/Common'
import { Button, IconButton, Input } from '../components/ui/Controls'
import { useData, useSession } from '../Session'

const friendsPath = 'me/friends'
const requestsPath = 'me/friend-requests'
const pageSize = 20
const sections = ['friends', 'incoming', 'outgoing']

export default function Friends() {
  const { t } = useTranslation()
  const { user, call } = useSession()
  const cache = useQueryClient()
  const [lookupId, setLookupId] = useState('')
  const [sentId, setSentId] = useState('')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const section = sections.includes(tab) ? tab : 'friends'
  const requestedPage = Number(params.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 0
  const found = useData('users/' + encodeURIComponent(lookupId), undefined, Boolean(lookupId))
  const showingFriends = section === 'friends'
  const list = useData(
    showingFriends ? friendsPath : requestsPath,
    {
      direction: showingFriends ? undefined : section,
      limit: pageSize,
      offset: page * pageSize,
    },
    true,
    { staleTime: 0 },
  )
  const action = useMutation({
    mutationFn: ({ path, method, body }) => call(path, { method, body }),
    onSuccess: async (_, operation) => {
      if (operation.body) setSentId(operation.body.user_id)
      else setSentId('')
      await Promise.all([
        cache.invalidateQueries({ queryKey: [friendsPath] }),
        cache.invalidateQueries({ queryKey: [requestsPath] }),
        cache.invalidateQueries({ queryKey: ['me/profile-overview'] }),
        cache.invalidateQueries({ queryKey: ['me/notifications'] }),
        cache.invalidateQueries({ queryKey: ['me/notifications/unread'] }),
      ])
    },
  })

  function find(event) {
    event.preventDefault()
    const id = new FormData(event.currentTarget).get('user_id').trim()
    action.reset()
    if (lookupId === id) found.refetch()
    else setLookupId(id)
  }

  function select(nextSection) {
    setParams({ tab: nextSection })
    action.reset()
  }

  function setPage(nextPage) {
    setParams({ tab: section, page: nextPage })
  }

  const sent = sentId === lookupId
  const ownProfile = found.data?.id === user.id
  return (
    <>
      <h1>{t('friends')}</h1>
      <section className="panel stack">
        <div className="row">
          <h2>{t('social.findUser')}</h2>
          <small className="right">{t('social.yourId', { id: user.id })}</small>
        </div>
        <ValidatedForm className="stack" onSubmit={find}>
          <Input
            name="user_id"
            label={t('social.userId')}
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            maxLength={19}
            required
          />
          <div className="row">
            <Button variant="accent" type="submit" disabled={found.isFetching || action.isPending}>
              {t('search')}
            </Button>
          </div>
        </ValidatedForm>
        {lookupId && (
          <State query={found}>
            {found.data && (
              <div className="row">
                <strong>{found.data.display_name}</strong>
                <small>#{found.data.id}</small>
                {ownProfile ? <span>{t('social.thisIsYou')}</span> : (
                  <Button className="right" disabled={action.isPending || sent} onClick={() =>
                    action.mutate({ path: requestsPath, method: 'POST', body: { user_id: lookupId } })
                  }>
                    {t(sent ? 'social.sent' : 'social.sendRequest')}
                  </Button>
                )}
              </div>
            )}
          </State>
        )}
      </section>
      <Failure error={action.error} />
      <section className="stack">
        <nav className="row" aria-label={t('friends')}>
          {sections.map((item) => (
            <button
              type="button"
              className="chip"
              key={item}
              aria-current={item === section}
              disabled={action.isPending}
              onClick={() => select(item)}
            >
              {t(item === 'friends' ? 'friends' : 'social.' + item)}
            </button>
          ))}
          <IconButton className="right" label={t('social.refresh')} disabled={list.isFetching} onClick={() => list.refetch()}>
            <RefreshCw size={18} />
          </IconButton>
        </nav>
        <State query={list} empty={!list.data?.length}>
          {list.data?.map((item) => {
            const person = showingFriends ? item : item.other_user
            const path = (showingFriends ? friendsPath : requestsPath) + '/' + item.id
            const removeLabel = showingFriends
              ? 'social.removeFriend'
              : section === 'incoming' ? 'social.decline' : 'social.withdraw'
            return (
              <div className="panel row" key={item.id}>
                <strong>{person.display_name}</strong>
                <small>#{person.id}</small>
                <div className="row right">
                  {section === 'incoming' && (
                    <Button variant="accent" disabled={action.isPending} onClick={() =>
                      action.mutate({ path: path + '/accept', method: 'PUT' })
                    }>
                      {t('social.accept')}
                    </Button>
                  )}
                  <Button disabled={action.isPending} onClick={() => {
                    if (showingFriends && !window.confirm(t('social.removeConfirm', { name: person.display_name }))) return
                    action.mutate({ path, method: 'DELETE' })
                  }}>
                    {t(removeLabel)}
                  </Button>
                </div>
              </div>
            )
          })}
        </State>
        {(page > 0 || list.data?.length === pageSize) && (
          <div className="row">
            <Button disabled={page === 0 || list.isFetching} onClick={() => setPage(page - 1)}>{t('prev')}</Button>
            <span>{page + 1}</span>
            <Button disabled={list.isFetching || list.data?.length !== pageSize} onClick={() => setPage(page + 1)}>{t('next')}</Button>
          </div>
        )}
      </section>
    </>
  )
}
