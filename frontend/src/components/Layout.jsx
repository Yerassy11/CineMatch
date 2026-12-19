import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router-dom'
import {
  House,
  Clapperboard,
  Tv,
  Sparkles,
  Bookmark,
  History,
  UserRound,
  UsersRound,
  Crown,
  Search,
  Film,
  Shield,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../Session'
import { Button } from './ui/Controls'
import { languages, labels } from '../i18n'
import { Failure } from './Common'
import Footer from './Footer'
import s from '../App.module.css'
const nav = [
  ['', House, 'home'],
  ['movies', Clapperboard, 'films'],
  ['series', Tv, 'series'],
  ['assistant', Sparkles, 'assistant'],
  ['watchlist', Bookmark, 'watchlist'],
  ['history', History, 'history'],
  ['profile', UserRound, 'profile'],
  ['friends', UsersRound, 'friends'],
]
function Sidebar() {
  const { t } = useTranslation()
  return (
    <aside className={s.side}>
      <Link className={s.brand} to="/">
        <Film /> <span>KinoLog</span>
      </Link>
      <nav aria-label={t('nav')}>
        {nav.map(([url, Icon, key]) => (
          <div key={key}>
            {key === 'watchlist' && <small>{t('library')}</small>}
            <NavLink title={t(key)} aria-label={t(key)} to={'/' + url}>
              <Icon />
              <span>{t(key)}</span>
            </NavLink>
          </div>
        ))}
      </nav>
      <Link to="/subscription" title="Premium" className={s.premium}>
        <Crown />
        <span>
          Premium
          <br />
          <small>{t('demo')}</small>
        </span>
      </Link>
    </aside>
  )
}
export function Language() {
  const { t } = useTranslation()
  const { lang, changeLanguage, edit } = useSession()
  return (
    <>
      <div className="switch" role="group" aria-label={t('language')}>
        {languages.map((code) => (
          <button
            type="button"
            key={code}
            lang={code}
            aria-pressed={lang === code}
            onClick={() => {
              if (code !== lang) changeLanguage(code)
            }}
          >
            {labels[code]}
          </button>
        ))}
      </div>
      <Failure error={edit.error} />
    </>
  )
}
function Header() {
  const { t } = useTranslation(),
    { user, logout } = useSession(),
    go = useNavigate()
  return (
    <header className={s.header}>
      <Link to="/" className={s.mobileBrand}>
        <Film size={18} /> KinoLog
      </Link>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          go('/search?q=' + encodeURIComponent(e.target.q.value.trim()))
        }}
      >
        <Search size={19} />
        <input
          name="q"
          maxLength={100}
          aria-label={t('search')}
          placeholder={t('find')}
        />
      </form>
      <Link className={s.mobilePlan} to="/subscription" aria-label="Premium">
        <Crown size={18} />
      </Link>
      <Language />
      {!user ? (
        <Button as={Link} to="/login">
          {t('login')}
        </Button>
      ) : (
        <details
          onClick={(e) => {
            if (e.target.closest('a,button')) e.currentTarget.open = false
          }}
        >
          <summary>
            <UserRound size={18} />
            <span>{user.display_name}</span>
          </summary>
          <section>
            <Link to="/profile">{t('profile')}</Link>
            <Link to="/friends">{t('friends')}</Link>
            <Link to="/subscription">Premium</Link>
            {user.role === 'admin' && <Link to="/admin">{t('admin')}</Link>}
            <button onClick={() => logout.mutate()}>{t('logout')}</button>
          </section>
        </details>
      )}
    </header>
  )
}
export function AppLayout() {
  const player = useMatch('/watch/:clipId')
  const admin = useMatch('/admin/*')
  const showFooter = !player && !admin
  return (
    <div className={s.shell}>
      <Sidebar />
      <div className={showFooter ? s.withFooter : undefined}>
        <Header />
        <main>
          <Outlet />
        </main>
        {showFooter && (
          <Footer>
            <Language />
          </Footer>
        )}
      </div>
    </div>
  )
}
export function AuthLayout() {
  return (
    <main className={s.auth}>
      <div className="row">
        <Link to="/" className={s.brand}>
          <Film />
          KinoLog
        </Link>
        <Language />
      </div>
      <Outlet />
    </main>
  )
}
export function AdminLayout() {
  const { t } = useTranslation()
  return (
    <>
      <h1>{t('admin')}</h1>
      <nav className="row">
        {['movies', 'genres', 'clips'].map((k) => (
          <NavLink className="chip" key={k} to={k}>
            {t(k)}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}
