import { useTranslation } from 'react-i18next'
import { Button } from './ui/Controls'
export function Failure({ error, retry }) {
  const { t } = useTranslation()
  if (!error) return null
  return (
    <div role="alert">
      {error.code
        ? t('errors.' + error.code, { defaultValue: t('error') })
        : t('error')}{' '}
      {retry && <Button onClick={() => retry()}>{t('retry')}</Button>}
    </div>
  )
}
export function State({ query, empty = false, children }) {
  const { t } = useTranslation()
  if (query.isPending)
    return (
      <div className="skeleton" role="status">
        {t('loading')}
      </div>
    )
  if (query.isError)
    return <Failure error={query.error} retry={query.refetch} />
  return empty ? <p>{t('empty')}</p> : children
}

export function ValidatedForm(props) {
  const { t } = useTranslation()
  function explain({ target }) {
    const { validity } = target
    const message = validity.valueMissing
      ? t('required')
      : validity.rangeUnderflow
        ? t('minimum', { value: target.min })
        : validity.rangeOverflow
          ? t('maximum', { value: target.max })
          : validity.tooShort
            ? t('length')
            : t('invalid')
    target.setCustomValidity(message)
  }
  return (
    <form
      {...props}
      onInvalid={explain}
      onInput={(e) => e.target.setCustomValidity('')}
    />
  )
}
