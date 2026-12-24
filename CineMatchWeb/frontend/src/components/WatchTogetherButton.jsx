import { useMutation } from '@tanstack/react-query'
import { UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../Session'
import { Failure } from './Common'
import { Button } from './ui/Controls'

export default function WatchTogetherButton({ clip }) {
  const { call, user } = useSession()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const create = useMutation({
    mutationFn: () => call('rooms', { method: 'POST', body: { clip_id: clip.id } }),
    onSuccess: ({ id }) => navigate('/rooms/' + id),
  })
  return (
    <div>
      <Button disabled={create.isPending} onClick={() => {
        if (user) create.mutate()
        else navigate('/login', { state: { from: pathname + search } })
      }}>
        <UsersRound size={17} aria-hidden="true" />
        {t('watchTogether.title')}
      </Button>
      <Failure error={create.error} />
    </div>
  )
}
