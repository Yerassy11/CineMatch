import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  House,
  Clapperboard,
  Tv,
  Search,
  Sparkles,
  UserRound,
  Bookmark,
  History,
  UsersRound,
  Crown,
  GraduationCap,
} from 'lucide-react'
import s from './Footer.module.css'

export default function Footer({ children }) {
  const { t } = useTranslation()
  return (
    <footer className={s.footer}>
      <div className={s.content}>
        <div className={s.brand}>
          <Link className={s.logo} to="/">
            <img src="/cine.svg" width="32" height="32" alt="" /> CineMatch
          </Link>
          <p>{t('footer.description')}</p>
        </div>
        <nav aria-label={t('footer.navigation')}>
          <h2>{t('footer.navigation')}</h2>
          <Link to="/">
            <House aria-hidden="true" />
            {t('home')}
          </Link>
          <Link to="/movies">
            <Clapperboard aria-hidden="true" />
            {t('films')}
          </Link>
          <Link to="/series">
            <Tv aria-hidden="true" />
            {t('series')}
          </Link>
          <Link to="/search">
            <Search aria-hidden="true" />
            {t('search')}
          </Link>
          <Link to="/assistant">
            <Sparkles aria-hidden="true" />
            {t('assistant')}
          </Link>
        </nav>
        <nav aria-label={t('footer.account')}>
          <h2>{t('footer.account')}</h2>
          <Link to="/profile">
            <UserRound aria-hidden="true" />
            {t('profile')}
          </Link>
          <Link to="/watchlist">
            <Bookmark aria-hidden="true" />
            {t('watchlist')}
          </Link>
          <Link to="/history">
            <History aria-hidden="true" />
            {t('history')}
          </Link>
          <Link to="/friends">
            <UsersRound aria-hidden="true" />
            {t('friends')}
          </Link>
          <Link to="/subscription">
            <Crown aria-hidden="true" />
            {t('subscription')}
          </Link>
        </nav>
        <section className={s.language}>
          <h2>{t('language')}</h2>
          {children}
        </section>
        <div className={s.bottom}>
          <small>© 2026 CineMatch. {t('footer.rights')}</small>
          <small>
            <GraduationCap size={21} aria-hidden="true" />
            {t('footer.project')}
          </small>
        </div>
      </div>
    </footer>
  )
}
