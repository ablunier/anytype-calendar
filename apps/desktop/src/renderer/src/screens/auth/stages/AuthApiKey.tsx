import { Button, Input } from '@renderer/components/ui'
import { AuthHead } from '@renderer/screens/auth/AuthShell'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface AuthApiKeyProps {
  onCancel: () => void
  onConnect: (apiKey: string) => void
}

export function AuthApiKey({ onCancel, onConnect }: AuthApiKeyProps): React.JSX.Element {
  const { t } = useTranslation()
  const [apiKey, setApiKey] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // The stage asks for nothing but the key, and is only reached by asking to paste one.
  useEffect(() => inputRef.current?.focus(), [])
  const key = apiKey.trim()

  return (
    <>
      <AuthHead icon="key-round" title={t('auth.apiKey.title')} body={t('auth.apiKey.body')} />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (key) onConnect(key)
        }}
      >
        <Input ref={inputRef} value={apiKey} onChange={setApiKey} label={t('auth.apiKey.label')} mono />
        <div className="mt-20 flex gap-8">
          <Button variant="secondary" size="lg" onClick={onCancel}>
            {t('common.back')}
          </Button>
          <Button type="submit" variant="primary" size="lg" fullWidth disabled={!key}>
            {t('auth.apiKey.connect')}
          </Button>
        </div>
      </form>
    </>
  )
}
