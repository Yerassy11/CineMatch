import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, Link2, UserRoundPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useData, useSession } from '../Session'
import { Failure, State } from '../components/Common'
import { Button } from '../components/ui/Controls'
import s from './WatchTogether.module.css'

const pageSize = 20

export default function RoomInvitation({ roomId, state, connected }) {
  const { t } = useTranslation()
  const { call } = useSession()
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState('')
  const [copied, setCopied] = useState(false)
  const invite = useRef(null)
  const friends = useData('me/friends', { limit: pageSize + 1, offset: page * pageSize }, !state.guestName)
  const change = useMutation({
    mutationFn: ({ method, userId }) => call('rooms/' + roomId + '/invitation', {
      method,
      body: userId ? { user_id: userId } : undefined,
    }),
    onSuccess: () => setSelected(''),
  })
  const rows = friends.data?.slice(0, pageSize) ?? []
  const disabled = !connected || change.isPending

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.current.value)
      setCopied(true)
    } catch {
      invite.current.focus()
      invite.current.select()
    }
  }

  function changePage(next) {
    setSelected('')
    setPage(next)
  }

  return (
    <section className={s.invite} aria-label={t('watchTogether.invite')}>
      <div className={s.inviteRow}>
        <label htmlFor="room-invite">{t('watchTogether.invite')}</label>
        <input id="room-invite" ref={invite} value={location.href} readOnly onFocus={(event) => event.currentTarget.select()} />
        <Button onClick={copy}>
          {copied ? <Check size={17} aria-hidden="true" /> : <Link2 size={17} aria-hidden="true" />}
          {t(copied ? 'watchTogether.copied' : 'watchTogether.copy')}
        </Button>
      </div>
      {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && (
        <small>{t('watchTogether.localInvite')}</small>
      )}
      {!state.guestName && (
        <div className={s.inviteFriends}>
          <State query={friends}>
            {rows.length ? (
              <form className={s.inviteRow} onSubmit={(event) => {
                event.preventDefault()
                if (selected) change.mutate({ method: 'PUT', userId: selected })
              }}>
                <label htmlFor="room-friend">{t('watchTogether.inviteFriend')}</label>
                <select id="room-friend" value={selected} disabled={disabled} onChange={(event) => setSelected(event.target.value)}>
                  <option value="">{t('watchTogether.chooseFriend')}</option>
                  {rows.map((person) => <option key={person.id} value={person.id}>{person.display_name} · #{person.id}</option>)}
                </select>
                <Button type="submit" variant="accent" disabled={disabled || !selected}>
                  <UserRoundPlus size={17} aria-hidden="true" />{t('send')}
                </Button>
              </form>
            ) : <p>{t('watchTogether.noFriends')}</p>}
          </State>
          {(page > 0 || (friends.data?.length ?? 0) > pageSize) && (
            <div className={s.invitePages}>
              <Button disabled={!page || disabled || friends.isFetching} onClick={() => changePage(page - 1)}>{t('prev')}</Button>
              <Button disabled={(friends.data?.length ?? 0) <= pageSize || disabled || friends.isFetching}
                onClick={() => changePage(page + 1)}>{t('next')}</Button>
            </div>
          )}
          {state.invitedName && (
            <div className={s.inviteRow}>
              <small role="status">{t('watchTogether.inviteSent', { name: state.invitedName })}</small>
              <Button disabled={disabled} onClick={() => change.mutate({ method: 'DELETE' })}>
                {t('watchTogether.cancelInvite')}
              </Button>
            </div>
          )}
          <Failure error={change.error} />
        </div>
      )}
    </section>
  )
}
