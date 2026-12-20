import { languages, labels } from '../i18n'
import { ValidatedForm } from '../components/Common'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useData, useWrite } from '../Session'
import { Input, Button } from '../components/ui/Controls'
import { Failure, State } from '../components/Common'
function Editor({ kind, record, close, submit, busy }) {
  const { t } = useTranslation(),
    genre = kind === 'genres',
    movie = kind === 'movies'
  const [invalid, setInvalid] = useState(false)
  function save(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    for (const key in data) {
      data[key] = data[key].trim()
      if (!data[key]) {
        if (!key.endsWith('_kk') && !['poster_filename', 'creator'].includes(key)) return setInvalid(true)
        data[key] = null
        continue
      }
      if (
        key.endsWith('_id') ||
        ['duration_seconds', 'release_year'].includes(key)
      )
        data[key] = Number(data[key])
    }
    if (kind === 'clips') data.premium_only = !!data.premium_only
    submit(data)
  }
  const number = (name, min, max) => (
    <Input
      type="number"
      required
      min={min}
      max={max}
      name={name}
      label={t(name)}
      defaultValue={record[name]}
    />
  )
  return (
    <ValidatedForm className="panel stack" onSubmit={save}>
      <h2>
        {t(record.id ? 'edit' : 'create')} · {t(kind)}
      </h2>
      {languages.map((lang) => {
        const required = lang !== 'kk'
        const suffix =
          labels[lang] + (required ? '' : ' (' + t('optional') + ')')
        const name = (genre ? 'name_' : 'title_') + lang,
          desc = 'description_' + lang
        return (
          <div className="stack" key={lang}>
            <Input
              label={t('title') + ' ' + suffix}
              required={required}
              maxLength={120}
              name={name}
              defaultValue={record[name] ?? ''}
            />
            {movie && (
              <label>
                {t('description')} {suffix}
                <textarea
                  required={required}
                  maxLength={2000}
                  name={desc}
                  defaultValue={record[desc] ?? ''}
                />
              </label>
            )}
          </div>
        )
      })}
      {movie && (
        <>
          <label>
            {t('catalogKind')}
            <select name="kind" defaultValue={record.kind ?? 'movie'}>
              <option value="movie">{t('filmKind')}</option>
              <option value="series">{t('seriesKind')}</option>
            </select>
          </label>
          <Input
            name="poster_filename"
            label={t('posterFilename')}
            maxLength={128}
            placeholder="poster.webp"
            defaultValue={record.poster_filename ?? ''}
          />
          <small>{t('posterFiles')}</small>
          <Input
            name="creator"
            label={t('movieCredits.editor')}
            maxLength={120}
            defaultValue={record.creator ?? ''}
          />
          {number('release_year', 1888, 2100)}
          {number('genre_id', 1)}
        </>
      )}
      {kind === 'clips' && (
        <>
          {number('movie_id', 1)}
          {number('duration_seconds', 1, 86400)}
          <Input
            label={t('filename')}
            pattern={String.raw`[\p{L}\p{N}][\p{L}\p{N}_\-]*\.mp4`}
            maxLength={128}
            required
            name="filename"
            defaultValue={record.filename}
          />
          <small>{t('files')}</small>
          <label>
            <input
              name="premium_only"
              type="checkbox"
              defaultChecked={record.premium_only}
            />{' '}
            Premium
          </label>
        </>
      )}
      {invalid && <p role="alert">{t('invalid')}</p>}
      <div className="row">
        <Button disabled={busy} type="submit">
          {t('apply')}
        </Button>
        <Button disabled={busy} onClick={close}>
          {t('close')}
        </Button>
      </div>
    </ValidatedForm>
  )
}
export default function Admin({ kind }) {
  const { t } = useTranslation(),
    [page, set] = useState(0),
    [record, open] = useState(null),
    cache = useQueryClient()
  const path = 'admin/' + kind,
    limit = 20,
    q = useData(path, { limit, offset: page * limit }),
    write = useWrite(path)
  function change(method, id, body) {
    if (method === 'DELETE' && !confirm(t('confirm') + ' #' + id + '?')) return
    write.mutate(
      { path: path + (id ? '/' + id : ''), method, body },
      {
        onSuccess: () => {
          open(null)
          cache.invalidateQueries()
        },
      },
    )
  }
  return (
    <>
      <Failure error={write.error} />
      {record ? (
        <Editor
          kind={kind}
          busy={write.isPending}
          record={record}
          close={() => {
            open(null)
            write.reset()
          }}
          submit={(data) => change(record.id ? 'PUT' : 'POST', record.id, data)}
        />
      ) : (
        <>
          <Button onClick={() => open({})}>{t('create')}</Button>
          <State query={q} empty={!q.data?.length}>
            {q.data?.map((item) => (
              <div className="panel row" key={item.id}>
                <strong>
                  #{item.id}{' '}
                  {languages
                    .map(
                      (code) => item['title_' + code] || item['name_' + code],
                    )
                    .filter(Boolean)
                    .join(' / ')}
                </strong>
                <Button className="right" onClick={() => open(item)}>
                  {t('edit')}
                </Button>
                <Button
                  variant="accent"
                  disabled={write.isPending}
                  onClick={() => change('DELETE', item.id)}
                >
                  {t('delete')}
                </Button>
              </div>
            ))}
          </State>
          <div className="row">
            <Button disabled={!page} onClick={() => set(page - 1)}>
              {t('prev')}
            </Button>
            {page + 1}
            <Button
              disabled={q.data?.length !== limit}
              onClick={() => set(page + 1)}
            >
              {t('next')}
            </Button>
          </div>
        </>
      )}
    </>
  )
}
