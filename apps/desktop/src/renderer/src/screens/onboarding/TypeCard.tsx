import { TypeTile } from '@renderer/components/app/TypeTile'
import { Checkbox, Select } from '@renderer/components/ui'
import { settingOptions, viewOf } from '@renderer/source/source-settings'
import type { CalendarSource, DateMapping, SourceChange } from '@renderer/types'
import { useTranslation } from 'react-i18next'

export interface TypeCardProps {
  type: CalendarSource
  checked: boolean
  mapping: DateMapping
  onToggle: () => void
  onChange: (change: SourceChange) => void
}

/**
 * The design nests the whole row in a clickable div with role="checkbox"; here the
 * checkbox is the real control and carries the label, so the card is keyboard-operable
 * and the two selects stay independently reachable.
 */
export function TypeCard({
  type,
  checked,
  mapping: { from, to, includesTime, view },
  onToggle,
  onChange,
}: TypeCardProps): React.JSX.Element {
  const { t } = useTranslation()
  /** An empty value can never be a property key. */
  const none = { value: '', label: t('common.none') }
  const options = settingOptions(type, { from })
  return (
    <div
      className={[
        'rounded-card border transition duration-base ease-standard',
        checked ? 'border-line-accent bg-surface-selected shadow-none' : 'border-line-subtle bg-surface-card shadow-1',
      ].join(' ')}
    >
      <div className="flex items-center gap-12 p-12">
        <TypeTile type={type} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="type-ui text-base text-ink-primary">{type.label}</span>
          {type.query ? (
            <span className="type-caption text-tiny text-ink-tertiary">
              {t('common.queryOf', { type: type.query.typeLabel })}
            </span>
          ) : null}
        </div>
        <Checkbox
          checked={checked}
          onChange={onToggle}
          ariaLabel={t('common.showTypeObjects', { label: type.label })}
        />
      </div>
      {checked ? (
        <div className="flex flex-col gap-8 px-12 pb-12">
          {type.query ? (
            <Select
              size="sm"
              label={t('common.view')}
              options={options.view}
              value={viewOf(type, view)?.key ?? ''}
              onChange={(view) => onChange({ view })}
            />
          ) : null}
          <div className="grid grid-cols-2 gap-8">
            <Select
              size="sm"
              label={t('common.fromDate')}
              options={options.from}
              value={from}
              onChange={(from) => onChange({ from })}
            />
            <Select
              size="sm"
              label={t('common.toDateOptional')}
              options={[none, ...options.to]}
              value={to ?? none.value}
              onChange={(value) => onChange({ to: value === none.value ? null : value })}
            />
          </div>
          <Checkbox
            checked={includesTime}
            onChange={(includesTime) => onChange({ includesTime })}
            label={t('onboarding.typeCard.includesTime')}
            description={t('onboarding.typeCard.includesTimeDescription')}
          />
        </div>
      ) : null}
    </div>
  )
}
