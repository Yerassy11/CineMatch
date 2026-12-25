import { useState, useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router-dom'
import {
  House,
  Bot,
  Clapperboard,
  Tv,
  Sparkles,
  Bookmark,
  History,
  UserRound,
  UsersRound,
  Crown,
  Search,
  PanelLeftOpen,
  PanelLeftClose,
  ChevronRight,
  ChevronDown,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../Session'
import { Button } from './ui/Controls'
import { languages, labels } from '../i18n'
import { Failure } from './Common'
import Footer from './Footer'
import { PreferencePrompt } from '../pages/ForYou'
import { NotificationBell } from '../pages/Notifications'
import s from '../App.module.css'
const nav = [
  ['', House, 'home'],
  ['for-you', Sparkles, 'cinema.forYou'],
  ['movies', Clapperboard, 'films'],
  ['series', Tv, 'series'],
  ['assistant', Bot, 'assistant'],
  ['watchlist', Bookmark, 'watchlist'],
  ['history', History, 'history'],
  ['profile', UserRound, 'profile'],
  ['friends', UsersRound, 'friends'],
]
function Sidebar({ collapsed, toggle }) {
  const { t } = useTranslation()
  const label = t(collapsed ? 'expandSidebar' : 'collapseSidebar')
  return (
    <aside className={s.side}>
      <div className={s.top}>
        <Link className={s.brand} aria-label="CineMatch" to="/">
          <img src="/cine.svg" width="32" height="32" alt="" /> <span>CineMatch</span>
        </Link>
        <button
          className={s.expand}
          aria-label={label}
          title={label}
          aria-expanded={!collapsed}
          aria-controls="site-nav"
          onClick={toggle}
        >
          {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
      </div>
      <nav id="site-nav" aria-label={t('nav')}>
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
      <NavLink to="/subscription" aria-label="Premium" title="Premium" className={s.premium}>
        <Crown />
        <span>
          Premium
          <br />
          <small>{t('demo')}</small>
        </span>
        <ChevronRight size={16} />
      </NavLink>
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
function Avatar({ user }) {
  const [failed, setFailed] = useState(null)
  const initials = user.display_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  return (
    <span className={s.avatar} aria-hidden="true">
      {user.avatar_url && user.avatar_url !== failed ? (
        <img src={user.avatar_url} alt="" onError={() => setFailed(user.avatar_url)} />
      ) : (
        initials
      )}
    </span>
  )
}

function Header() {
  const menu = useRef(null)
  useEffect(() => {
    function dismiss(event) {
      if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [])
  const { t } = useTranslation(),
    { user, logout } = useSession(),
    go = useNavigate()
  return (
    <header className={s.header}>
      <Link to="/" className={s.mobileBrand}>
        <img src="/cine.svg" width="32" height="32" alt="" /> CineMatch
      </Link>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          go('/search?q=' + encodeURIComponent(e.target.q.value.trim()))
        }}
      >
        <Search size={19} />
        <input name="q" maxLength={100} aria-label={t('search')} placeholder={t('find')} />
      </form>
      <Link className={s.mobilePlan} to="/subscription" aria-label="Premium">
        <Crown size={18} />
      </Link>
      <Language />
      {user && <NotificationBell />}
      {!user ? (
        <Button as={Link} to="/login">
          {t('login')}
        </Button>
      ) : (
        <details
          ref={menu}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              menu.current.open = false
              menu.current.querySelector('summary').focus()
            }
          }}
          onClick={(e) => {
            if (e.target.closest('a,button')) e.currentTarget.open = false
          }}
        >
          <summary aria-label={t('profile') + ' · ' + user.display_name} title={user.display_name}>
            <Avatar user={user} />
            <ChevronDown size={16} aria-hidden="true" />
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
const tabletQuery = '(max-width: 1050px)'

function useSidebar() {
  const [tablet, setTablet] = useState(() => matchMedia(tabletQuery).matches)
  const [choices, setChoices] = useState(() => ({
    desktop: localStorage.getItem('cinematch.sidebar.desktop') === 'collapsed',
    tablet: localStorage.getItem('cinematch.sidebar.tablet') !== 'expanded',
  }))
  useEffect(() => {
    const media = matchMedia(tabletQuery)
    const resize = () => setTablet(media.matches)
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  const size = tablet ? 'tablet' : 'desktop'
  const collapsed = choices[size]
  function toggle() {
    setChoices({ ...choices, [size]: !collapsed })
    localStorage.setItem('cinematch.sidebar.' + size, collapsed ? 'expanded' : 'collapsed')
  }
  return { collapsed, toggle }
}

export function AppLayout() {
  const sidebar = useSidebar()
  const player = useMatch('/watch/:clipId')
  const admin = useMatch('/admin/*')
  const showFooter = !player && !admin
  return (
    <div className={s.shell} data-collapsed={sidebar.collapsed}>
      <Sidebar {...sidebar} />
      <div className={showFooter ? s.withFooter : undefined}>
        <Header />
        <main>
          {!admin && !player && <PreferencePrompt />}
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
          <img src="/cine.svg" width="32" height="32" alt="" />
          CineMatch
        </Link>
        <Language />
      </div>
      <Outlet />
    </main>
  )
}
