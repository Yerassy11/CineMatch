import Home from './pages/Home'
import ForYou from './pages/ForYou'
import { lazy, Suspense } from 'react'
import { Routes, Route, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Session, Guard } from './Session'
import { AppLayout, AuthLayout } from './components/Layout'
import { History, Watchlist } from './components/Movies'
import { Catalog, Search } from './pages/Catalog'
import Details from './pages/Details'
import { Auth } from './pages/Account'
import { Profile, PublicProfile } from './pages/Profile'
import { Payment, Subscription } from './pages/Subscription'
import Friends from './pages/Friends'
import Admin from './pages/Admin'
import { AdminLayout, AdminOverview } from './pages/AdminWorkspace'
import { AdminUsers, AdminSubscriptions } from './pages/AdminUsers'
import Player from './pages/Player'
import Assistant from './pages/Assistant'
import Notifications from './pages/Notifications'

const WatchTogether = lazy(() => import('./pages/WatchTogether'))

export default function App() {
  const { t } = useTranslation()
  return (
    <Session>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="login" element={<Auth />} />
          <Route path="register" element={<Auth key="register" register />} />
        </Route>
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="movies" element={<Catalog kind="movie" />} />
          <Route path="movies/:movieId" element={<Details />} />
          <Route path="series" element={<Catalog kind="series" />} />
          <Route path="series/:movieId" element={<Details />} />
          <Route path="watch/:clipId" element={<Player />} />
          <Route path="search" element={<Search />} />
          <Route path="subscription" element={<Subscription />} />
          <Route path="profiles/:userId" element={<PublicProfile />} />
          <Route element={<Guard />}>
            <Route path="for-you" element={<ForYou />} />
            <Route path="rooms/:roomId" element={
              <Suspense fallback={<div className="skeleton" role="status">{t('loading')}</div>}>
                <WatchTogether />
              </Suspense>
            } />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/subscription" element={<Subscription />} />
            <Route path="payment/:checkoutId" element={<Payment />} />
            <Route path="friends" element={<Friends />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="watchlist" element={<Watchlist />} />
            <Route path="history" element={<History />} />
            <Route path="assistant" element={<Assistant />} />
          </Route>
          <Route element={<Guard admin />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              {['movies', 'genres', 'clips'].map((kind) => (
                <Route
                  key={kind}
                  path={kind}
                  element={<Admin key={kind} kind={kind} />}
                />
              ))}
              <Route path="users" element={<AdminUsers />} />
              <Route path="subscriptions" element={<AdminSubscriptions />} />
            </Route>
          </Route>
          <Route path="403" element={<h1>403 · {t('denied')}</h1>} />
          <Route
            path="*"
            element={
              <>
                <h1>404 · {t('missing')}</h1>
                <Link to="/">{t('home')}</Link>
              </>
            }
          />
        </Route>
      </Routes>
    </Session>
  )
}
