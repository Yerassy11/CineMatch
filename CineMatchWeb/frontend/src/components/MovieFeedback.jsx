import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useData, useSession, useWrite } from '../Session'
import { Failure, State, ValidatedForm } from './Common'
import { Button } from './ui/Controls'

export default function MovieFeedback({ movieId }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { user } = useSession()
  const fieldId = useId()
  const cache = useQueryClient()
  const path = 'me/feedback/' + movieId
  const commentsPath = 'movies/' + movieId + '/comments'
  const mine = useData(path, undefined, !!user)
  const [page, setPage] = useState(0)
  const limit = 20
  const comments = useData(commentsPath, { limit, offset: page * limit })
  const write = useWrite(path, 'me/recommendations')

  function save(event) {
    event.preventDefault()
    const { rating, comment } = Object.fromEntries(new FormData(event.currentTarget))
    write.mutate(
      { body: { rating: rating ? Number(rating) : null, comment } },
      { onSuccess: () => Promise.all([
        cache.invalidateQueries({ queryKey: ['me/feedback'] }),
        cache.invalidateQueries({ queryKey: [commentsPath] }),
      ]) },
    )
  }

  return (
    <section className="stack">
      <h2>{t('profilePage.tabs.comments')}</h2>
      {user ? <State query={mine}>
        <ValidatedForm className="panel stack" onSubmit={save}>
          <div>
            <label htmlFor={fieldId + '-rating'}>{t('profilePage.yourRating')}</label>
            <select id={fieldId + '-rating'} name="rating" defaultValue={mine.data?.rating ?? ''}>
              <option value="">{t('profilePage.noRating')}</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} / 10</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={fieldId + '-comment'}>{t('profilePage.yourComment')}</label>
            <textarea id={fieldId + '-comment'} name="comment" maxLength={500} defaultValue={mine.data?.comment} />
          </div>
          <div className="row">
            <Button variant="accent" type="submit" disabled={write.isPending}>{t('apply')}</Button>
            {write.isSuccess && <span role="status">{t('saved')}</span>}
          </div>
          <Failure error={write.error} />
        </ValidatedForm>
      </State> : <div className="row">
        <Button as={Link} to="/login" state={{ from: pathname }}>{t('login')}</Button>
      </div>}
      <State query={comments} empty={!comments.data?.length}>
        {comments.data?.map((entry) => (
          <article className="panel stack" key={entry.author.id}>
            <strong><Link to={'/profiles/' + entry.author.id}>{entry.author.display_name}</Link></strong>
            <p style={{ whiteSpace: 'pre-wrap' }}>{entry.comment}</p>
          </article>
        ))}
      </State>
      {(page > 0 || comments.data?.length === limit) && <div className="row">
        <Button disabled={!page} onClick={() => setPage(page - 1)}>{t('prev')}</Button>
        <Button disabled={comments.data?.length !== limit} onClick={() => setPage(page + 1)}>{t('next')}</Button>
      </div>}
    </section>
  )
}
