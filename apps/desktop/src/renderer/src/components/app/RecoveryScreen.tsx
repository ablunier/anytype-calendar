import { Button, EmptyState } from '@renderer/components/ui'
import { useTranslation } from 'react-i18next'

export interface RecoveryScreenProps {
  onReload: () => void
}

export function RecoveryScreen({ onReload }: RecoveryScreenProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="flex h-screen items-center justify-center bg-surface-page">
      <EmptyState
        icon="refresh-cw"
        title={t('recovery.title')}
        description={t('recovery.description')}
        action={<Button onClick={onReload}>{t('recovery.reload')}</Button>}
      />
    </div>
  )
}
