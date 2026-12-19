import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Film } from 'lucide-react'
import layout from '../App.module.css'
import s from './Footer.module.css'

export default function Footer({ children }) {
  const { t } = useTranslation()
  return (
    <footer className={s.footer}>
      <div className={s.content}>
        <div className={s.brand}>
          <Link className={layout.brand} to="/">
            <Film aria-hidden="true" /> KinoLog
          </Link>
          <p>{t('footer.description')}</p>
        </div>
        <nav aria-label={t('footer.navigation')}>
          <h2>{t('footer.navigation')}</h2>
          <Link to="/">{t('home')}</Link>
          <Link to="/movies">{t('films')}</Link>
          <Link to="/series">{t('series')}</Link>
          <Link to="/search">{t('search')}</Link>
          <Link to="/assistant">{t('assistant')}</Link>
        </nav>
        <nav aria-label={t('footer.account')}>
          <h2>{t('footer.account')}</h2>
          <Link to="/profile">{t('profile')}</Link>
          <Link to="/watchlist">{t('watchlist')}</Link>
          <Link to="/history">{t('history')}</Link>
          <Link to="/friends">{t('friends')}</Link>
          <Link to="/subscription">{t('subscription')}</Link>
        </nav>
        <section className={s.language}>
          <h2>{t('language')}</h2>
          {children}
        </section>
        <small>© 2026 KinoLog. {t('footer.rights')}</small>
      </div>
    </footer>
  )
}
