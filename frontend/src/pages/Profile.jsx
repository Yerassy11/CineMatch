import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Share2, UserPlus } from 'lucide-react'
import { Failure, State, ValidatedForm } from '../components/Common'
import { Grid, History } from '../components/Movies'
import { Button, Input } from '../components/ui/Controls'
import { useData, useLibrary, useSession, useWrite } from '../Session'
import { SubscriptionStatus } from './Subscription'
import styles from './Profile.module.css'

const themes = ['wine', 'night', 'forest', 'amber']
const sections = ['overview', 'ratings', 'watchlist', 'comments', 'settings']

function Avatar({ name, url }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase()
  return <span className={styles.avatar} aria-hidden="true">
    {initials}
    {url && <img key={url} src={url} alt="" onError={(event) => event.currentTarget.hidden = true} />}
  </span>
}

function ProfileCover({ person, children, tools }) {
  return (
    <section className={styles.cover} data-theme={person.theme}>
      {tools && <div className={styles.coverTools}>{tools}</div>}
      <div className={styles.identity}>
        <Avatar name={person.display_name} url={person.avatar_url} />
        <div className={styles.name}>
          <small>#{person.id}</small>
          <h1>{person.display_name}</h1>
          {person.bio && <p>{person.bio}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

function Share({ id }) {
  const [result, setResult] = useState('')
  const { t } = useTranslation()
  const url = new URL('/profiles/' + id, window.location.origin).href
  async function share() {
    try {
      await navigator.clipboard.writeText(url)
      setResult('copied')
    } catch {
      setResult('showLink')
    }
  }
  return (
    <>
      <Button onClick={share}><Share2 size={17} />{t('profilePage.share')}</Button>
      {result === 'copied' && <span role="status">{t('profilePage.copied')}</span>}
      {result === 'showLink' && (
        <Input label={t('profilePage.shareLink')} value={url} readOnly onFocus={(e) => e.currentTarget.select()} />
      )}
    </>
  )
}

function ThemePicker() {
  const { t } = useTranslation()
  const { user, edit, lang } = useSession()
  return (
    <details className={styles.themes}>
      <summary>{t('profilePage.changeBackground')}</summary>
      <div className="row">
        {themes.map((theme) => (
          <button key={theme} type="button" data-theme={theme}
            aria-label={t('profilePage.themes.' + theme)} title={t('profilePage.themes.' + theme)}
            aria-pressed={user.theme === theme} disabled={edit.isPending}
            onClick={() => edit.mutate({ language: lang, theme })} />
        ))}
      </div>
    </details>
  )
}

function Suggestions({ entries }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const write = useWrite('me/friend-requests')
  if (!entries?.length) return null
  return (
    <section className="stack">
      <h2>{t('profilePage.suggestions')}</h2>
      <div className="grid">
        {entries.map((person) => (
          <article key={person.id} className={`panel row ${styles.suggestion}`}>
            <Avatar name={person.display_name} />
            <Link to={'/profiles/' + person.id}>{person.display_name}</Link>
            <Button className="right" disabled={write.isPending} onClick={() => write.mutate(
              { method: 'POST', body: { user_id: person.id } },
              { onSuccess: () => cache.invalidateQueries({ queryKey: ['me/profile-overview'] }) },
            )}>{t('social.sendRequest')}</Button>
          </article>
        ))}
      </div>
      <Failure error={write.error} />
    </section>
  )
}

function ProfileSettings() {
  const { user, edit, logout, lang, changeLanguage } = useSession()
  const { t } = useTranslation()
  return (
    <>
      <AvatarSettings />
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

function AvatarSettings() {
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

function SavedTitles() {
  const items = useLibrary('watchlist')
  return <State query={items} empty={!items.data?.length}><Grid movies={items.data ?? []} /></State>
}

function FeedbackList({ section }) {
  const [page, setPage] = useState(0)
  const { t } = useTranslation()
  const limit = 20
  const list = useData('me/feedback', { section, limit, offset: page * limit })
  return (
    <>
      <State query={list} empty={!list.data?.length}>
        {list.data?.map(({ movie, rating, comment }) => (
          <article className="panel stack" key={movie.id}>
            <Link to={`/${movie.kind === 'series' ? 'series' : 'movies'}/${movie.id}`}>{movie.title}</Link>
            {section === 'ratings' ? <strong>{rating} / 10</strong> : <p className={styles.comment}>{comment}</p>}
          </article>
        ))}
      </State>
      {(page > 0 || list.data?.length === limit) && (
        <div className="row">
          <Button disabled={!page} onClick={() => setPage(page - 1)}>{t('prev')}</Button>
          <Button disabled={list.data?.length !== limit} onClick={() => setPage(page + 1)}>{t('next')}</Button>
        </div>
      )}
    </>
  )
}

export function Profile() {
  const { user, edit } = useSession()
  const { t } = useTranslation()
  const overview = useLibrary('profile-overview')
  const [params] = useSearchParams()
  const selected = params.get('tab')
  const tab = sections.includes(selected) ? selected : 'overview'
  const stats = overview.data
  return (
    <div className="stack">
      <ProfileCover person={user} tools={<ThemePicker />}>
        <div className={styles.coverBottom}>
          {stats && <div className={styles.stats}>
            <Link to="/friends"><strong>{stats.friends}</strong><span>{t('friends')}</span></Link>
            <Link to="/history"><strong>{stats.watched}</strong><span>{t('profilePage.watched')}</span></Link>
            <Link to="?tab=watchlist"><strong>{stats.watchlist}</strong><span>{t('watchlist')}</span></Link>
          </div>}
          <div className="row">
            <Button as={Link} variant="accent" to="/friends"><UserPlus size={17} />{t('profilePage.addFriends')}</Button>
            <Share id={user.id} />
            <Button as={Link} to="?tab=settings"><Pencil size={16} />{t('edit')}</Button>
          </div>
        </div>
      </ProfileCover>
      <Failure error={overview.error} retry={overview.refetch} />
      <Failure error={edit.error} />
      <nav className={styles.tabs} aria-label={t('profile')}>
        {sections.map((section) => (
          <Link key={section} className="chip" aria-current={section === tab ? 'page' : undefined}
            to={section === 'overview' ? '/profile' : '?tab=' + section}>
            {t('profilePage.tabs.' + section)}
          </Link>
        ))}
      </nav>
      {tab === 'overview' && <><Suggestions entries={stats?.suggestions} /><History /></>}
      {tab === 'watchlist' && <SavedTitles />}
      {(tab === 'ratings' || tab === 'comments') && <FeedbackList key={tab} section={tab} />}
      {tab === 'settings' && <ProfileSettings />}
    </div>
  )
}

export function PublicProfile() {
  const { userId } = useParams()
  const { user } = useSession()
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const result = useData('profiles/' + encodeURIComponent(userId))
  const write = useWrite('me/friend-requests')
  return (
    <State query={result}>
      {result.data && <ProfileCover person={result.data}>
        <div className="row">
          {user?.id === result.data.id ? (
            <Button as={Link} to="/profile">{t('profile')}</Button>
          ) : user ? (
            <Button variant="accent" disabled={write.isPending || write.isSuccess}
              onClick={() => write.mutate({ method: 'POST', body: { user_id: result.data.id } })}>
              {t(write.isSuccess ? 'social.sent' : 'social.sendRequest')}
            </Button>
          ) : <Button as={Link} to="/login" state={{ from: pathname }}>{t('login')}</Button>}
          <Share id={result.data.id} />
        </div>
        <Failure error={write.error} />
      </ProfileCover>}
    </State>
  )
}
