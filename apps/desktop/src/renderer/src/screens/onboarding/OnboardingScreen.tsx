import { NotGrantedSpacesHint } from '@renderer/components/app/NotGrantedSpacesHint'
import { SpaceMonogram } from '@renderer/components/app/SpaceMonogram'
import { Wordmark } from '@renderer/components/app/Wordmark'
import { Button, EmptyState, Icon } from '@renderer/components/ui'
import { useSourceSelection } from '@renderer/hooks/useSourceSelection'
import { queriesInSpace, typesInSpace } from '@renderer/lib/calendar'
import { syncDetailText } from '@renderer/lib/sync-text'
import type { CalendarSelection, CalendarSource, Space, SyncView } from '@renderer/types'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SpacePicker } from './SpacePicker'
import { TypeCard } from './TypeCard'

export interface OnboardingScreenProps {
  spaces: Space[]
  types: CalendarSource[]
  sync: SyncView
  /** The key's grant leaves some of the account's spaces out of `spaces`. */
  hasNotGrantedSpaces: boolean
  /** Read once, when the account has first been read. */
  initial: CalendarSelection
  onRetrySync: () => void
  /** Rejects when the Selection could not be saved. */
  onContinue: (selected: CalendarSelection) => Promise<void>
  /** Rejects when the Selection could not be saved. */
  onSkip: () => Promise<void>
}

/** Shown on first run only. */
export function OnboardingScreen({
  spaces,
  types,
  sync,
  hasNotGrantedSpaces,
  initial,
  onRetrySync,
  onContinue,
  onSkip,
}: OnboardingScreenProps): React.JSX.Element {
  const { t } = useTranslation()
  const [saveFailed, setSaveFailed] = useState(false)
  const saving = useRef(false)
  const saveOnce = (save: () => Promise<void>): void => {
    // Saves run in order, so a Skip behind a pending Continue would overwrite the choices.
    if (saving.current) return
    saving.current = true
    // Down while the save runs, so that failing again is seen, and announced, again.
    setSaveFailed(false)
    save()
      .catch(() => setSaveFailed(true))
      .finally(() => {
        saving.current = false
      })
  }
  const skip = (): void => saveOnce(onSkip)
  return (
    <div className="flex h-full flex-col bg-surface-page">
      <header className="flex h-topbar shrink-0 items-center gap-12 border-b border-line-subtle bg-surface-card px-16">
        <Wordmark />
        <span className="type-caption text-tiny text-ink-tertiary">{t('onboarding.label')}</span>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={skip}>
          {t('onboarding.skip')}
        </Button>
      </header>

      {sync.hasResult ? (
        <Picker
          spaces={spaces}
          hasNotGrantedSpaces={hasNotGrantedSpaces}
          types={types}
          initial={initial}
          onContinue={(selected) => saveOnce(() => onContinue(selected))}
          onSkip={skip}
        />
      ) : (
        <main className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-32">
          {sync.state === 'error' ? (
            <EmptyState
              icon="circle-alert"
              title={t('common.readAgain')}
              description={t('common.spacesUnreadable', { detail: syncDetailText(t, sync.detail) ?? '' })}
              action={
                <Button variant="secondary" size="md" iconLeft="refresh-cw" onClick={onRetrySync}>
                  {t('common.tryAgain')}
                </Button>
              }
            />
          ) : (
            <EmptyState icon="loader-circle" title={t('common.reading')} description={t('common.readingDescription')} />
          )}
        </main>
      )}

      {saveFailed ? (
        <div
          role="alert"
          className="flex shrink-0 items-center gap-8 border-t border-line-subtle bg-surface-card px-24 py-8"
        >
          <Icon name="circle-alert" size={14} className="text-ink-danger" />
          <span className="type-caption text-tiny text-ink-danger">{t('onboarding.saveFailed')}</span>
        </div>
      ) : null}
    </div>
  )
}

interface PickerProps {
  spaces: Space[]
  hasNotGrantedSpaces: boolean
  types: CalendarSource[]
  initial: CalendarSelection
  onContinue: (selected: CalendarSelection) => void
  onSkip: () => void
}

/** Mounted only once the account has been read, so the selection starts from real types. */
function Picker({ spaces, hasNotGrantedSpaces, types, initial, onContinue, onSkip }: PickerProps): React.JSX.Element {
  const { t } = useTranslation()
  const selection = useSourceSelection(types, initial)
  const chosenSpaces = spaces.filter((space) => selection.spaceKeys.includes(space.key))
  const chosenQueries = selection.activeTypes.filter((type) => type.query !== undefined).length
  const card = (type: CalendarSource): React.JSX.Element => {
    const mapping = selection.mappingFor(type)
    return (
      <TypeCard
        key={type.key}
        type={type}
        checked={selection.typeKeys.includes(type.key)}
        from={mapping.from}
        to={mapping.to}
        includesTime={mapping.includesTime}
        view={mapping.view}
        onToggle={() => selection.toggleType(type.key)}
        onFromChange={(value) => selection.setFrom(type.key, value)}
        onToChange={(value) => selection.setTo(type.key, value)}
        onIncludesTimeChange={(value) => selection.setIncludesTime(type.key, value)}
        onViewChange={(value) => selection.setView(type.key, value)}
      />
    )
  }

  return (
    <>
      <main className="min-h-0 flex-1 overflow-auto px-32 pt-32 pb-24">
        <div className="mx-auto max-w-1000">
          <h1 className="mb-8 type-title text-h2 text-ink-primary">{t('onboarding.heading')}</h1>
          <p className="mb-24 max-w-prose-max type-lead text-lead text-pretty text-ink-secondary">
            {t('onboarding.lead')}
          </p>
          {hasNotGrantedSpaces ? (
            <div className="mb-24 max-w-prose-max">
              <NotGrantedSpacesHint />
            </div>
          ) : null}

          <div className="grid grid-picker items-start gap-32">
            <SpacePicker
              spaces={spaces}
              types={types}
              selectedKeys={selection.spaceKeys}
              onToggle={selection.toggleSpace}
            />

            <div className="flex flex-col gap-20">
              {chosenSpaces.map((space) => {
                const spaceTypes = typesInSpace(types, space.key)
                const spaceQueries = queriesInSpace(types, space.key)
                return (
                  <section key={space.key}>
                    <div className="mb-8 flex items-center gap-8">
                      <SpaceMonogram space={space} />
                      <h2 className="type-ui text-small text-ink-primary">{space.name}</h2>
                      <span className="type-numeral text-tiny text-ink-tertiary">
                        {t('onboarding.datedTypesCount', { count: spaceTypes.length })}
                      </span>
                    </div>
                    {spaceTypes.length === 0 ? (
                      <p className="type-body text-small text-ink-tertiary">{t('common.noDatedType')}</p>
                    ) : (
                      <div className="grid grid-cols-2 items-start gap-10">{spaceTypes.map(card)}</div>
                    )}
                    {spaceQueries.length > 0 ? (
                      <>
                        <h3 className="mt-12 mb-8 type-caption text-tiny text-ink-tertiary">{t('common.queries')}</h3>
                        <div className="grid grid-cols-2 items-start gap-10">{spaceQueries.map(card)}</div>
                      </>
                    ) : null}
                  </section>
                )
              })}
              {chosenSpaces.length === 0 ? (
                <p className="type-body text-small text-ink-tertiary">{t('onboarding.pickSpace')}</p>
              ) : null}
            </div>
          </div>
        </div>
      </main>

      <footer className="flex shrink-0 items-center gap-12 border-t border-line-subtle bg-surface-card px-24 py-12">
        <span className="type-numeral text-small text-ink-secondary">
          {t('common.spacesCount', { count: chosenSpaces.length })} ·{' '}
          {t('onboarding.typesCount', { count: selection.activeTypes.length - chosenQueries })}
          {chosenQueries > 0 ? ` · ${t('onboarding.queriesCount', { count: chosenQueries })}` : null}
        </span>
        <div className="flex-1" />
        <Button variant="ghost" size="md" onClick={onSkip}>
          {t('onboarding.skipForNow')}
        </Button>
        <Button variant="primary" size="md" iconRight="chevron-right" onClick={() => onContinue(selection.selected)}>
          {t('onboarding.continue')}
        </Button>
      </footer>
    </>
  )
}
