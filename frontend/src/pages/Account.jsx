import { ValidatedForm } from '../components/Common'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useSession } from '../Session'
import { Button, Input, IconButton } from '../components/ui/Controls'
import { Failure } from '../components/Common'
import { destination } from '../api/utils'
export function Auth({ register = false }) {
  const { t } = useTranslation(),
    { user, call, lang, login } = useSession(),
    { state } = useLocation()
  const [show, toggle] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState()
  if (user) return <Navigate replace to={destination(state?.from)} />
  async function submit(e) {
    e.preventDefault()
    const { email, password, display_name } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < (register ? 10 : 1) ||
      (register && !display_name.trim())
    )
      return setError({ code: 'invalid_request' })
    setBusy(true)
    setError(null)
    try {
      if (register)
        await call('auth/register', {
          method: 'POST',
          body: {
            email,
            password,
            display_name: display_name.trim(),
            language: lang,
          },
        })
      await login({ email, password })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <ValidatedForm className="panel stack" onSubmit={submit}>
      <h1>{t(register ? 'register' : 'login')}</h1>
      {register && (
        <Input name="display_name" label={t('name')} required maxLength={120} />
      )}
      <Input
        name="email"
        label={t('email')}
        type="email"
        autoComplete="email"
        required
        maxLength={254}
      />
      <div className="row">
        <Input
          name="password"
          label={t('password')}
          autoComplete={register ? 'new-password' : 'current-password'}
          type={show ? 'text' : 'password'}
          required
          minLength={register ? 10 : 1}
          maxLength={128}
        />
        <IconButton
          label={t(show ? 'hide' : 'show')}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </IconButton>
      </div>
      {register && <small>{t('length')}</small>}
      <Failure error={error} />
      <Button type="submit" disabled={busy}>
        {t(busy ? 'loading' : register ? 'register' : 'login')}
      </Button>
      <Link state={state} to={register ? '/login' : '/register'}>
        {t(register ? 'login' : 'register')}
      </Link>
    </ValidatedForm>
  )
}
