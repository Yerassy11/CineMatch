import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useData, useSession, useWrite } from '../Session'
import { languages, labels } from '../i18n'
import { Failure, State, ValidatedForm } from '../components/Common'
import { Button, Input } from '../components/ui/Controls'
import { AdminConfirmation, AdminTable, useAdminRows } from './AdminWorkspace'
import s from './Admin.module.css'

function PlanStatus({ row }) {
  const { t, i18n } = useTranslation()
  if (!row.billing_plan) return <span>{t('adminPanel.free')}</span>
  return (
    <div className={s.cellStack}>
      <span className={s.status} data-active={row.active}>{t(row.active ? 'adminPanel.active' : 'adminPanel.expired')}</span>
      <small>{t('adminPanel.' + row.billing_plan)} · {new Date(row.expires_at).toLocaleString(i18n.resolvedLanguage)}</small>
    </div>
  )
}

function UserEditor({ record, self, submit, cancel, busy }) {
  const { t } = useTranslation()
  function save(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    submit({ ...fields, email: fields.email.trim(), role: fields.role ?? record.role })
  }
  return (
    <ValidatedForm className={s.editor} onSubmit={save}>
      <h2>{t(record.id ? 'adminPanel.editUser' : 'adminPanel.newUser')}</h2>
      <div className={s.fields}>
        <Input label={t('adminPanel.name')} name="display_name" required maxLength={120} defaultValue={record.display_name} />
        <Input label={t('email')} name="email" type="email" required maxLength={254} defaultValue={record.email} />
        {!record.id && <Input label={t('password')} name="password" type="password" autoComplete="new-password"
          minLength={10} maxLength={128} required />}
        <label>{t('adminPanel.role')}
          <select name="role" defaultValue={record.role || 'user'} disabled={self}>
            <option value="user">{t('adminPanel.user')}</option>
            <option value="admin">{t('adminPanel.administrator')}</option>
          </select>
        </label>
        <label>{t('language')}
          <select name="language" defaultValue={record.language || 'ru'}>
            {languages.map((language) => <option key={language} value={language}>{labels[language]}</option>)}
          </select>
        </label>
      </div>
      <div className={s.actions}>
        <Button type="submit" variant="accent" disabled={busy}>{t('apply')}</Button>
        <Button onClick={cancel} disabled={busy}>{t('close')}</Button>
      </div>
    </ValidatedForm>
  )
}

export function AdminUsers() {
  const { t } = useTranslation()
  const { user } = useSession()
  const [role, setRole] = useState('')
  const [editor, setEditor] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const list = useAdminRows('users', { role: role || undefined })
  const write = useWrite('admin/users', 'admin/overview', 'admin/subscriptions', 'me')
  function open(record) {
    setDeleting(null)
    write.reset()
    setEditor(record)
  }
  function submit(method, id, body) {
    write.mutate({ path: 'admin/users' + (id ? '/' + id : ''), method, body }, {
      onSuccess: () => { setEditor(null); setDeleting(null); if (method !== 'PUT') list.setPage(0) },
    })
  }
  return (
    <div className={s.section}>
      <Failure error={write.error} />
      {editor ? <UserEditor record={editor} self={editor.id === user.id} busy={write.isPending}
        submit={(body) => submit(editor.id ? 'PUT' : 'POST', editor.id, body)}
        cancel={() => { setEditor(null); write.reset() }} /> : (
        <>
          {deleting && <AdminConfirmation busy={write.isPending} confirm={() => submit('DELETE', deleting.id)}
            cancel={() => { setDeleting(null); write.reset() }}>
            {t('adminPanel.deleteUser', { name: deleting.display_name })}
          </AdminConfirmation>}
          <AdminTable title={t('adminPanel.users')} list={list} create={() => open({})}
            heading={[t('adminPanel.account'), t('adminPanel.role'), t('subscription'), t('adminPanel.actions')]}
            filters={<label>{t('adminPanel.role')}
              <select value={role} onChange={(event) => { setRole(event.target.value); list.setPage(0) }}>
                <option value="">{t('adminPanel.all')}</option>
                <option value="user">{t('adminPanel.user')}</option>
                <option value="admin">{t('adminPanel.administrator')}</option>
              </select>
            </label>}
            renderRow={(row) => (
              <tr key={row.id}>
                <td><div className={s.cellStack}><strong>{row.display_name}</strong><small>#{row.id} · {row.email}</small></div></td>
                <td><span className={s.status} data-active={row.role === 'admin'}>
                  {t(row.role === 'admin' ? 'adminPanel.administrator' : 'adminPanel.user')}
                </span></td>
                <td><PlanStatus row={row} /></td>
                <td><div className={s.actions}>
                  <Button disabled={write.isPending} onClick={() => open(row)}>{t('edit')}</Button>
                  <Button as={Link} to={'/admin/subscriptions?user=' + row.id}>{t('subscription')}</Button>
                  {row.id !== user.id && <Button disabled={write.isPending} onClick={() => {
                    write.reset()
                    setDeleting(row)
                  }}>{t('delete')}</Button>}
                </div></td>
              </tr>
            )}
          />
        </>
      )}
    </div>
  )
}

function localDateTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function SubscriptionFields({ user, submit, busy }) {
  const { t } = useTranslation()
  const [plan, setPlan] = useState(user.billing_plan || 'premium')
  const [expiry, setExpiry] = useState(() => localDateTime(
    user.active ? new Date(user.expires_at) : new Date(Date.now() + 30 * 86400000),
  ))
  const [dateError, setDateError] = useState(false)
  function save(event) {
    event.preventDefault()
    const date = new Date(expiry)
    if (!(date.getTime() > Date.now())) {
      setDateError(true)
      return
    }
    submit(user.id, { billing_plan: plan, expires_at: date.toISOString() })
  }
  return (
    <ValidatedForm className={s.subscriptionFields} onSubmit={save}>
      <p><strong>{user.display_name}</strong> · {user.email}</p>
      <div className={s.fields}>
        <label>{t('adminPanel.plan')}
          <select value={plan} onChange={(event) => {
            const next = event.target.value
            setPlan(next)
            if (!user.active) {
              setExpiry(localDateTime(new Date(Date.now() + (next === 'premium_yearly' ? 365 : 30) * 86400000)))
              setDateError(false)
            }
          }}>
            <option value="premium">{t('adminPanel.premium')}</option>
            <option value="premium_yearly">{t('adminPanel.premium_yearly')}</option>
          </select>
        </label>
        <Input label={t('adminPanel.expires')} type="datetime-local" required value={expiry}
          onChange={(event) => { setDateError(false); setExpiry(event.target.value) }} />
      </div>
      {dateError && <p role="alert">{t('adminPanel.futureDate')}</p>}
      <Button type="submit" variant="accent" disabled={busy}>{t('apply')}</Button>
    </ValidatedForm>
  )
}

function SubscriptionEditor({ initialId, submit, cancel, busy }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initialId)
  const [userId, setUserId] = useState(initialId)
  const user = useData('admin/users/' + userId, undefined, /^[1-9]\d{0,18}$/.test(userId))
  return (
    <div className={s.editor}>
      <div className={s.titleRow}>
        <h2>{t('adminPanel.manageSubscription')}</h2>
        <Button onClick={cancel} disabled={busy}>{t('close')}</Button>
      </div>
      <ValidatedForm className={s.lookup} onSubmit={(event) => {
        event.preventDefault()
        setUserId(draft)
      }}>
        <Input label={t('social.userId')} value={draft} inputMode="numeric" required pattern="[1-9][0-9]{0,18}"
          maxLength={19} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" disabled={busy}>{t('search')}</Button>
      </ValidatedForm>
      {/^[1-9]\d{0,18}$/.test(userId) && userId === draft && (
        <State query={user}>
          {user.data && <SubscriptionFields key={userId} user={user.data} submit={submit} busy={busy} />}
        </State>
      )}
    </div>
  )
}

export function AdminSubscriptions() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const requested = params.get('user')
  const [editor, setEditor] = useState(requested !== null && /^[1-9]\d{0,18}$/.test(requested) ? requested : null)
  const [deleting, setDeleting] = useState(null)
  const [status, setStatus] = useState('active')
  const list = useAdminRows('subscriptions', { status })
  const write = useWrite('admin/subscriptions', 'admin/users', 'admin/overview', 'me/subscription')
  function clearEditor() {
    setEditor(null)
    if (requested !== null) setParams({}, { replace: true })
  }
  function save(method, id, body) {
    write.mutate({ path: 'admin/subscriptions/' + id, method, body }, {
      onSuccess: () => { clearEditor(); setDeleting(null); list.setPage(0) },
    })
  }
  function open(id) {
    write.reset()
    setDeleting(null)
    setEditor(String(id))
  }
  return (
    <div className={s.section}>
      <Failure error={write.error} />
      {editor !== null ? (
        <SubscriptionEditor key={editor} initialId={editor} busy={write.isPending}
          submit={(id, body) => save('PUT', id, body)}
          cancel={() => { clearEditor(); write.reset() }} />
      ) : (
        <>
          {deleting && <AdminConfirmation busy={write.isPending} confirm={() => save('DELETE', deleting.id)}
            cancel={() => { setDeleting(null); write.reset() }}>
            {t('adminPanel.revokeUser', { name: deleting.display_name })}
          </AdminConfirmation>}
          <AdminTable title={t('adminPanel.subscriptions')} list={list} create={() => open('')}
            heading={[t('adminPanel.account'), t('subscription'), t('adminPanel.actions')]}
            filters={<label>{t('adminPanel.status')}
              <select value={status} onChange={(event) => { setStatus(event.target.value); list.setPage(0) }}>
                <option value="active">{t('adminPanel.active')}</option>
                <option value="expired">{t('adminPanel.expired')}</option>
                <option value="all">{t('adminPanel.all')}</option>
              </select>
            </label>}
            renderRow={(row) => (
              <tr key={row.id}>
                <td><div className={s.cellStack}><strong>{row.display_name}</strong><small>#{row.id} · {row.email}</small></div></td>
                <td><PlanStatus row={row} /></td>
                <td><div className={s.actions}>
                  <Button disabled={write.isPending} onClick={() => open(row.id)}>{t('edit')}</Button>
                  <Button disabled={write.isPending} onClick={() => {
                    write.reset()
                    setDeleting(row)
                  }}>{t('adminPanel.revoke')}</Button>
                </div></td>
              </tr>
            )}
          />
        </>
      )}
    </div>
  )
}
