import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Failure, ValidatedForm } from '../components/Common'
import { Button, Input } from '../components/ui/Controls'
import { useSession } from '../Session'
import { SubscriptionStatus } from './Subscription'

export default function ProfileSettings({ Avatar }) {
  const { user, edit, logout, lang, changeLanguage } = useSession()
  const { t } = useTranslation()
  return (
    <>
      <AvatarSettings Avatar={Avatar} />
      <ValidatedForm className="panel stack" onSubmit={(event) => {
        event.preventDefault()
        edit.mutate({ ...Object.fromEntries(new FormData(event.currentTarget)), language: lang })
      }}>
        <Input label={t('email')} value={user.email} readOnly />
        <Input label={t('name')} name="display_name" defaultValue={user.display_name} required maxLength={120} pattern={'.*\\S.*'} />
        <label>{t('profilePage.bio')}<textarea name="bio" maxLength={240} defaultValue={user.bio} /></label>
        <label>
          {t('preferred')}
          <select value={lang} onChange={(event) => changeLanguage(event.target.value)}>
            <option value="kk">Қазақша</option>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </label>
        <div className="row">
          <Button variant="accent" type="submit" disabled={edit.isPending}>{t('apply')}</Button>
          {edit.isSuccess && <span role="status">{t('saved')}</span>}
        </div>
      </ValidatedForm>
      <SubscriptionStatus />
      <div className="row"><Button onClick={() => logout.mutate()}>{t('logout')}</Button></div>
    </>
  )
}

function AvatarSettings({ Avatar }) {
  const { user, call } = useSession()
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [file, setFile] = useState(null)
  const write = useMutation({
    mutationFn: (image) => call('me/avatar', image ? { method: 'PUT', file: image } : { method: 'DELETE' }),
    onSuccess: (profile) => {
      cache.setQueryData(['me'], profile)
      cache.invalidateQueries({ queryKey: ['profiles/' + profile.id] })
      setFile(null)
    },
  })
  const tooLarge = file?.size > 3 * 1024 * 1024
  return (
    <section className="panel stack">
      <h2>{t('profilePage.avatar')}</h2>
      <div className="row">
        <Avatar name={user.display_name} url={user.avatar_url} />
        <Input key={user.avatar_url ?? 'default'} label={t('profilePage.chooseAvatar')} type="file"
          accept="image/jpeg,image/png,image/webp" onChange={(e) => {
            write.reset()
            setFile(e.target.files[0] ?? null)
          }} />
      </div>
      <div className="row">
        <Button variant="accent" disabled={!file || tooLarge || write.isPending} onClick={() => write.mutate(file)}>
          {t('profilePage.saveAvatar')}
        </Button>
        {user.avatar_url && <Button disabled={write.isPending} onClick={() => write.mutate(null)}>
          {t('profilePage.removeAvatar')}
        </Button>}
        {write.isSuccess && <span role="status">{t('saved')}</span>}
      </div>
      <Failure error={tooLarge ? { code: 'avatar_too_large' } : write.error} />
    </section>
  )
}
