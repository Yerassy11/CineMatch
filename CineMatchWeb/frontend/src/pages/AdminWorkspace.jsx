import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { BarChart3, Clapperboard, Film, Plus, Search, Tags, Ticket, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useData } from '../Session'
import { State } from '../components/Common'
import { Button } from '../components/ui/Controls'
import s from './Admin.module.css'

const sections = [
  ['', 'adminPanel.overview', BarChart3],
  ['movies', 'movies', Film],
  ['genres', 'genres', Tags],
  ['clips', 'clips', Clapperboard],
  ['users', 'adminPanel.users', UsersRound],
  ['subscriptions', 'adminPanel.subscriptions', Ticket],
]
const pageSize = 20

export function AdminLayout() {
  const { t } = useTranslation()
  return (
    <section className={s.workspace}>
      <h1>{t('adminPanel.title')}</h1>
      <nav className={s.nav} aria-label={t('adminPanel.title')}>
        {sections.map(([path, label, Icon]) => (
          <NavLink key={path} end={!path} to={path || '/admin'}>
            <Icon size={17} aria-hidden="true" /> {t(label)}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </section>
  )
}

export function AdminOverview() {
  const { t, i18n } = useTranslation()
  const overview = useData('admin/overview')
  const cards = [
    ['users', 'adminPanel.users', '/admin/users', UsersRound],
    ['active_subscriptions', 'adminPanel.activeSubscriptions', '/admin/subscriptions', Ticket],
    ['films', 'films', '/admin/movies', Film],
    ['series', 'series', '/admin/movies', Film],
    ['genres', 'genres', '/admin/genres', Tags],
    ['clips', 'clips', '/admin/clips', Clapperboard],
  ]
  const number = new Intl.NumberFormat(i18n.resolvedLanguage)
  return (
    <State query={overview}>
      <div className={s.metrics}>
        {overview.data && cards.map(([key, label, to, Icon]) => (
          <Link key={key} className={s.metric} to={to}>
            <Icon size={20} aria-hidden="true" />
            <strong>{number.format(overview.data[key])}</strong>
            <span>{t(label)}</span>
          </Link>
        ))}
      </div>
    </State>
  )
}

export function useAdminRows(kind, filters) {
  const [page, setPage] = useState(0)
  const [q, setQuery] = useState('')
  const query = useData('admin/' + kind, { ...filters, q, limit: pageSize + 1, offset: page * pageSize })
  const rows = query.data?.slice(0, pageSize) ?? []
  return {
    query, rows, page, setPage, q,
    search: (value) => { setQuery(value); setPage(0) },
    next: (query.data?.length ?? 0) > pageSize,
  }
}

function SearchForm({ value, apply }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value)
  return (
    <form className={s.search} role="search" onSubmit={(event) => {
      event.preventDefault()
      apply(text.trim())
    }}>
      <Search size={17} aria-hidden="true" />
      <input type="search" value={text} maxLength={120} placeholder={t('adminPanel.search')}
        aria-label={t('adminPanel.search')} onChange={(event) => {
          setText(event.target.value)
          if (!event.target.value) apply('')
        }} />
      <Button type="submit">{t('search')}</Button>
    </form>
  )
}

export function AdminTable({ title, heading, list, renderRow, create, filters }) {
  const { t } = useTranslation()
  return (
    <section className={s.section}>
      <div className={s.titleRow}>
        <h2>{title}</h2>
        {create && <Button variant="accent" onClick={create}><Plus size={17} aria-hidden="true" />{t('create')}</Button>}
      </div>
      <div className={s.filters}>
        <SearchForm value={list.q} apply={list.search} />
        {filters}
      </div>
      <State query={list.query}>
        {list.rows.length ? (
          <div className={s.tableWrap}>
            <table className={s.table} aria-label={title}>
              <thead><tr>{heading.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{list.rows.map(renderRow)}</tbody>
            </table>
          </div>
        ) : <p className={s.empty}>{t('adminPanel.empty')}</p>}
      </State>
      {(list.page > 0 || list.next) && (
        <div className={s.pagination}>
          <Button disabled={list.page === 0 || list.query.isFetching} onClick={() => list.setPage(list.page - 1)}>{t('prev')}</Button>
          <span>{t('adminPanel.page', { number: list.page + 1 })}</span>
          <Button disabled={!list.next || list.query.isFetching} onClick={() => list.setPage(list.page + 1)}>{t('next')}</Button>
        </div>
      )}
    </section>
  )
}

export function AdminConfirmation({ children, cancel, confirm, busy }) {
  const { t } = useTranslation()
  const notice = useRef(null)
  useEffect(() => { notice.current?.focus() }, [children])

  return (
    <div className={s.confirmation} ref={notice} tabIndex={-1}>
      <p role="alert">{children}</p>
      <div className={s.actions}>
        <Button onClick={cancel} disabled={busy}>{t('close')}</Button>
        <Button variant="accent" onClick={confirm} disabled={busy}>{t('adminPanel.confirm')}</Button>
      </div>
    </div>
  )
}
