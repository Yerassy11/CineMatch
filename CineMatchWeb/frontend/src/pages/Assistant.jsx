import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkles } from 'lucide-react'
import { useSession, useData } from '../Session'
import { State, Failure } from '../components/Common'
import { MovieCard } from '../components/Movies'
import { Button, Input } from '../components/ui/Controls'
function Recommendation({ id }) {
  const q = useData('movies/' + id)
  return <State query={q}>{q.data && <MovieCard movie={q.data} />}</State>
}
export default function Assistant() {
  const { call, lang } = useSession(),
    { t } = useTranslation()
  // Each response belongs to the language in which it was requested.
  const [threads, setThreads] = useState({})
  const { log = [], text = '', pending = '', error } = threads[lang] ?? {}
  function update(fields) {
    setThreads((old) => ({ ...old, [lang]: { ...old[lang], ...fields } }))
  }
  async function send(message) {
    if (!message || pending) return
    update({ pending: message, error: null, text: '' })
    try {
      const reply = await call('assistant/chat', {
        method: 'POST',
        lang,
        body: { message },
      })
      update({ log: [...log, { message, ...reply }], pending: '' })
    } catch (e) {
      update({ error: e, text: message, pending: '' })
    }
  }
  return (
    <>
      <h1>
        <Sparkles /> {t('assistant')}
      </h1>
      {!log.length && !pending && (
        <section className="panel stack promo">
          <h2>{t('prompt')}</h2>
          <div className="row">
            {['idea', 'idea2', 'idea3'].map((k) => (
              <Button key={k} onClick={() => send(t(k))}>
                {t(k)}
              </Button>
            ))}
          </div>
        </section>
      )}
      <div className="stack" aria-live="polite">
        {log.map(({ message, answer, movie_ids }, i) => (
          <section className="stack" key={i}>
            <div className="bubble">{message}</div>
            <div className="panel">{answer}</div>
            <div className="grid">
              {movie_ids.map((id) => (
                <Recommendation key={id} id={id} />
              ))}
            </div>
          </section>
        ))}
        {pending && (
          <>
            <div className="bubble">{pending}</div>
            {t('loading')}
          </>
        )}
        <Failure error={error} retry={() => send(text.trim())} />
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          send(text.trim())
        }}
      >
        <Input
          label={t('message')}
          maxLength={1000}
          disabled={!!pending}
          value={text}
          onChange={(e) => update({ text: e.target.value })}
        />
        <Button
          type="submit"
          disabled={!text.trim() || !!pending}
          variant="accent"
        >
          {t('send')}
        </Button>
      </form>
    </>
  )
}
