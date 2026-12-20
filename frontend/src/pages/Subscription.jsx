import { Calendar, Check, Clapperboard, Crown } from 'lucide-react'
import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { active, destination } from '../api/utils'
import { Failure, State } from '../components/Common'
import { Badge, Button } from '../components/ui/Controls'
import { useData, useLibrary, useSession, useWrite } from '../Session'
import styles from './Subscription.module.css'

const checkouts = 'me/subscription/checkouts'

function money(amount, lang) {
  return new Intl.NumberFormat(lang, {
    style: 'currency',
    currency: 'KZT',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function SubscriptionStatus({ link = true, renderActions }) {
  const { t } = useTranslation()
  const { lang } = useSession()
  const status = useLibrary('subscription')
  const premium = active(status.data)
  return (
    <State query={status}>
      <div className="panel row">
        <strong>
          {premium
            ? t('expires', { date: new Date(status.data.expires_at).toLocaleDateString(lang) })
            : t('checkout.freePlan')}
        </strong>
        {link && <Link to="/subscription">{t('subscription')} →</Link>}
        {premium && renderActions?.()}
      </div>
    </State>
  )
}

export function Subscription() {
  const { t } = useTranslation()
  const { user, lang } = useSession()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const status = useLibrary('subscription')
  const premium = active(status.data)
  const current = premium ? status.data.billing_plan : 'free'
  const plans = useData('subscriptions/plans')
  const create = useWrite(checkouts)
  const cancel = useWrite('me/subscription')
  const from = destination(new URLSearchParams(search).get('from'))
  const returnQuery = from === '/' ? '' : '?' + new URLSearchParams({ from })
  const busy = create.isPending || cancel.isPending

  function choose(planCode) {
    if (!user) {
      navigate('/login', { state: { from: pathname + search } })
      return
    }
    create.mutate(
      { method: 'POST', body: { plan_code: planCode } },
      { onSuccess: (checkout) => navigate(destination(checkout.payment_url) + returnQuery) },
    )
  }

  return (
    <div className={styles.pricing}>
      <header className={styles.heading}>
        <strong>
          <Crown aria-hidden="true" /> CineMatch Premium
        </strong>
        <h1>{t('pricing.title')}</h1>
        <p>{t('pricing.subtitle')}</p>
      </header>
      {user && <Failure error={status.error} retry={status.refetch} />}
      {premium && (
        <div className="row">
          <strong>
            {t('expires', { date: new Date(status.data.expires_at).toLocaleDateString(lang) })}
          </strong>
          <Button
            className="right"
            disabled={busy}
            onClick={() => {
              if (window.confirm(t('cancelConfirm'))) cancel.mutate({ method: 'DELETE' })
            }}
          >
            {t('cancel')}
          </Button>
        </div>
      )}
      <State query={plans}>
        <div className={styles.plans}>
          {plans.data?.map((plan) => {
            const featured = plan.code === 'premium'
            const selected = (!user || status.isSuccess) && current === plan.code
            const Icon = featured ? Crown : plan.requires_payment ? Calendar : Clapperboard
            const features = plan.requires_payment ? ['all', 'manage', 'catalog'] : ['free', 'list']
            return (
              <section key={plan.code} className={styles.plan} data-featured={featured}>
                {featured && <span className={styles.ribbon}>{t('pricing.recommended')}</span>}
                <div className={styles.icon}>
                  <Icon size={32} aria-hidden="true" />
                </div>
                <h2>{plan.name}</h2>
                <strong className={styles.price}>KZT {plan.amount_kzt.toLocaleString(lang)}</strong>
                <p>{plan.duration_days && t('checkout.duration', { count: plan.duration_days })}</p>
                <ul>
                  {features.map((key) => (
                    <li key={key}>
                      <Check size={20} aria-hidden="true" />
                      {t('pricing.' + key)}
                    </li>
                  ))}
                </ul>
                {plan.requires_payment ? (
                  <Button disabled={busy} onClick={() => choose(plan.code)}>
                    {t(selected ? 'pricing.renew' : 'checkout.choose')}
                  </Button>
                ) : (
                  <span className={styles.free}>
                    {t(selected ? 'pricing.current' : 'checkout.freePlan')}
                  </span>
                )}
              </section>
            )
          })}
        </div>
      </State>
      <Failure error={create.error ?? cancel.error} />
      <small>{t('checkout.demoNotice')}</small>
    </div>
  )
}

export function Payment() {
  const { t } = useTranslation()
  const { call, lang } = useSession()
  const { checkoutId } = useParams()
  const { search } = useLocation()
  const cache = useQueryClient()
  const path = checkouts + '/' + encodeURIComponent(checkoutId)
  const query = useData(path)
  const plans = useData('subscriptions/plans')
  const checkout = query.data
  const from = destination(new URLSearchParams(search).get('from'))
  const plansPath = '/subscription' + (from === '/' ? '' : '?' + new URLSearchParams({ from }))
  const refetch = query.refetch
  const status = checkout?.status
  const expiresAt = checkout?.expires_at
  const action = useMutation({
    mutationFn: (operation) => call(path + '/' + operation, { method: 'POST' }),
    onSuccess: async (result) => {
      await cache.cancelQueries({ queryKey: [path] })
      cache.setQueriesData({ queryKey: [path] }, result)
      if (result.status === 'paid') {
        await cache.invalidateQueries({ queryKey: ['me/subscription'] })
      }
    },
    onError: (error) => {
      if (error.code === 'checkout_closed') return refetch()
    },
  })

  useEffect(() => {
    if (status !== 'pending') return
    const timer = setTimeout(refetch, Math.max(0, Date.parse(expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [status, expiresAt, refetch])

  const plan = plans.data?.find(({ code }) => code === checkout?.plan_code)
  return (
    <>
      <h1>{t('checkout.title')}</h1>
      <State query={query}>
        {checkout && (
          <section className={`panel stack ${styles.payment}`}>
            <div className="row">
              {plan && <h2>{plan.name}</h2>}
              <Badge>{t('checkout.status.' + status)}</Badge>
            </div>
            <p>{t('checkout.demoNotice')}</p>
            <div className={styles.offer}>
              <strong>{money(checkout.amount_kzt, lang)}</strong>
              <small>{t('checkout.duration', { count: checkout.duration_days })}</small>
            </div>
            {status === 'pending' && (
              <p>
                {t('checkout.validUntil', {
                  time: new Date(expiresAt).toLocaleTimeString(lang, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })}
              </p>
            )}
            {status === 'paid' && (
              <p role="status">
                {t('expires', {
                  date: new Date(checkout.subscription_expires_at).toLocaleDateString(lang),
                })}
              </p>
            )}
            {status === 'expired' && <p>{t('checkout.startAgain')}</p>}
            <Failure error={action.error} />
            {status === 'pending' ? (
              <div className="row">
                <Button
                  variant="accent"
                  disabled={action.isPending}
                  onClick={() => action.mutate('confirm')}
                >
                  {t('checkout.confirm')}
                </Button>
                <Button disabled={action.isPending} onClick={() => action.mutate('cancel')}>
                  {t('checkout.cancelPayment')}
                </Button>
              </div>
            ) : (
              status === 'paid' && (
                <div className="row">
                  <Button as={Link} variant="accent" to={from === '/' ? '/profile' : from}>
                    {t(from === '/' ? 'profile' : 'checkout.returnToContent')}
                  </Button>
                </div>
              )
            )}
          </section>
        )}
      </State>
      <Link className="chip" to={plansPath}>
        {t('checkout.backToPlans')}
      </Link>
    </>
  )
}
