import { languages, labels } from '../i18n'
import { ValidatedForm } from '../components/Common'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useData, useWrite } from '../Session'
import { Input, Button } from '../components/ui/Controls'
import { Failure } from '../components/Common'
import { AdminConfirmation, AdminTable, useAdminRows } from './AdminWorkspace'
import { clock } from '../api/utils'
import s from './Admin.module.css'

const episodeFields = ['season_number', 'episode_number']

function Editor({ kind, record, close, submit, busy }) {
  const { t, i18n } = useTranslation(),
    genre = kind === 'genres',
    movie = kind === 'movies'
  const [invalid, setInvalid] = useState(false)
  const choices = useData('admin/' + (movie ? 'genres' : 'movies'), { limit: 100 }, !genre)
  function save(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    for (const key in data) {
      data[key] = data[key].trim()
      if (!data[key]) {
        if (!key.endsWith('_kk') && !['poster_filename', 'backdrop_filename', 'creator', 'release_year', ...episodeFields].includes(key)) return setInvalid(true)
        data[key] = null
        continue
      }
      if (
        key.endsWith('_id') ||
        ['duration_seconds', 'release_year', ...episodeFields].includes(key)
      )
        data[key] = Number(data[key])
    }
    if (kind === 'clips' || movie) data.premium_only = !!data.premium_only
    if (kind === 'clips') {
      data.is_trailer = !!data.is_trailer
    }
    submit(data)
  }
  const number = (name, min, max, list, required = true) => (
    <Input
      type="number"
      required={required}
      min={min}
      max={max}
      name={name}
      label={t(name)}
      defaultValue={record[name] ?? ''}
      list={list}
    />
  )
  return (
    <ValidatedForm className={s.editor} onSubmit={save}>
      <h2>
        {t(record.id ? 'edit' : 'create')} · {t(kind)}
      </h2>
      <div className={s.fields}>{languages.map((lang) => {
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
      })}</div>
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
            name="backdrop_filename"
            label={t('backdropFilename')}
            maxLength={128}
            placeholder="backdrop.webp"
            defaultValue={record.backdrop_filename ?? ''}
          />
          <Input
            name="creator"
            label={t('movieCredits.editor')}
            maxLength={120}
            defaultValue={record.creator ?? ''}
          />
          {number('release_year', 1888, 2100, undefined, !record.id || record.release_year != null)}
          {number('genre_id', 1, 'catalog-references')}
          <label>
            <input name="premium_only" type="checkbox" defaultChecked={record.premium_only} />{' '}
            {t('adminPanel.premiumOnly')}
          </label>
        </>
      )}
      {kind === 'clips' && (
        <>
          {number('movie_id', 1, undefined, 'catalog-references')}
          {number('duration_seconds', 1, 86400)}
          <div className={s.fields}>
            {number('season_number', 1, 9999, undefined, false)}
            {number('episode_number', 1, 9999, undefined, false)}
          </div>
          <small>{t('playback.episodeFieldsHint')}</small>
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
          <label>
            <input name="is_trailer" type="checkbox" defaultChecked={record.is_trailer} />{' '}
            {t('playback.trailer')}
          </label>
        </>
      )}
      {!genre && (
        <datalist id="catalog-references">
          {choices.data?.map((row) => (
            <option
              key={row.id}
              value={row.id}
              label={row['name_' + i18n.resolvedLanguage] || row['title_' + i18n.resolvedLanguage] || row.name_ru || row.title_ru}
            />
          ))}
        </datalist>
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
  const { t, i18n } = useTranslation(),
    [record, open] = useState(null),
    [deleting, setDeleting] = useState(null),
    cache = useQueryClient()
  const path = 'admin/' + kind,
    list = useAdminRows(kind),
    write = useWrite(path)
  function change(method, id, body) {
    write.mutate(
      { path: path + (id ? '/' + id : ''), method, body },
      {
        onSuccess: () => {
          open(null)
          setDeleting(null)
          if (method === 'POST' || method === 'DELETE') list.setPage(0)
          cache.invalidateQueries()
        },
      },
    )
  }
  function itemTitle(item) {
    const field = kind === 'genres' ? 'name_' : 'title_'
    return item[field + i18n.resolvedLanguage] || item[field + 'ru'] || item[field + 'en']
  }

  return (
    <div className={s.section}>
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
          {deleting && <AdminConfirmation busy={write.isPending} confirm={() => change('DELETE', deleting.id)}
            cancel={() => { setDeleting(null); write.reset() }}>
            {t('adminPanel.deleteCatalog', { name: itemTitle(deleting) })}
          </AdminConfirmation>}
          <AdminTable
            title={t(kind)}
            list={list}
            heading={['ID', t('title'), t('adminPanel.details'), t('adminPanel.actions')]}
            create={() => { setDeleting(null); write.reset(); open({}) }}
            renderRow={(item) => (
              <tr key={item.id}>
                <td>#{item.id}</td>
                <td><strong>{itemTitle(item)}</strong></td>
                <td>{kind === 'movies' ? t(item.kind === 'series' ? 'seriesKind' : 'filmKind') + (item.release_year == null ? '' : ' · ' + item.release_year)
                  : kind === 'clips' ? item.filename + ' · ' + clock(item.duration_seconds) : item.name_en}</td>
                <td><div className={s.actions}>
                  <Button disabled={write.isPending} onClick={() => { setDeleting(null); write.reset(); open(item) }}>{t('edit')}</Button>
                  <Button disabled={write.isPending} onClick={() => { write.reset(); setDeleting(item) }}>{t('delete')}</Button>
                </div></td>
              </tr>
            )}
          />
        </>
      )}
    </div>
  )
}
