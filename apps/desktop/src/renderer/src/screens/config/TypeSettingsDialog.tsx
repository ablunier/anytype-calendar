import { Button, Checkbox, Dialog, Select } from '@renderer/components/ui'
import { colourOptions, dateOptions, doneOptions, locationOptions, viewOptions } from '@renderer/lib/calendar'
import type { CalendarSource, DateMapping, SourceChange } from '@renderer/types'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PanelPropertyList } from './PanelPropertyList'

export interface TypeSettingsDialogProps {
  type: CalendarSource
  open: boolean
  mapping: DateMapping
  onClose: () => void
  onChange: (change: SourceChange) => void
}

/** Every change is saved as it is made, like the rest of Settings, so closing it keeps them. */
export function TypeSettingsDialog({
  type,
  open,
  mapping: { from, to, includesTime, colourBy, view, panel, done, location },
  onClose,
  onChange,
}: TypeSettingsDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  /** An empty value can never be a property key. */
  const none = { value: '', label: t('common.none') }
  const typeColour = { value: '', label: t('config.typeColour') }
  const selects = colourOptions(type)

  return (
    <Dialog
      open={open}
      width="wide"
      title={type.label}
      {...(type.query ? { description: t('common.queryOf', { type: type.query.typeLabel }) } : {})}
      onClose={onClose}
      footer={
        <Button variant="primary" size="md" onClick={onClose}>
          {t('config.typeSettingsClose')}
        </Button>
      }
    >
      <div className="flex flex-col gap-20">
        <Section title={t('config.datesSection')}>
          <div className="grid grid-cols-2 gap-12">
            <Select
              label={t('common.fromDate')}
              options={dateOptions(type)}
              value={from}
              onChange={(from) => onChange({ from })}
            />
            <Select
              label={t('common.toDateOptional')}
              options={[none, ...dateOptions(type).filter((option) => option.value !== from)]}
              value={to ?? none.value}
              onChange={(value) => onChange({ to: value === none.value ? null : value })}
            />
          </div>
          <Checkbox
            checked={includesTime}
            onChange={(includesTime) => onChange({ includesTime })}
            label={t('config.includesTime')}
            description={t('config.includesTimeDescription')}
          />
        </Section>

        <Section title={t('config.appearanceSection')}>
          <div className="grid grid-cols-2 gap-12">
            {type.query ? (
              // Until one is picked, Anytype reads the first.
              <Select
                label={t('common.view')}
                options={viewOptions(type)}
                value={view ?? type.query.views[0]?.key ?? ''}
                onChange={(view) => onChange({ view })}
              />
            ) : null}
            <Select
              label={t('config.colour')}
              options={[typeColour, ...selects]}
              value={colourBy ?? typeColour.value}
              disabled={selects.length === 0}
              onChange={(value) => onChange({ colourBy: value === typeColour.value ? null : value })}
            />
          </div>
          {selects.length === 0 ? (
            <p className="type-caption text-tiny text-ink-tertiary">{t('config.noColourProperty')}</p>
          ) : null}
        </Section>

        <Section title={t('config.panelSection')}>
          <div className="grid grid-cols-2 gap-12">
            <Select
              label={t('config.done')}
              options={[none, ...doneOptions(type)]}
              value={done ?? none.value}
              onChange={(value) => onChange({ done: value === none.value ? null : value })}
            />
            <Select
              label={t('config.location')}
              options={[none, ...locationOptions(type)]}
              value={location ?? none.value}
              onChange={(value) => onChange({ location: value === none.value ? null : value })}
            />
          </div>
          <div className="flex flex-col gap-6">
            <span className="type-ui text-small text-ink-secondary">{t('config.panelShown')}</span>
            <span className="type-caption text-tiny text-ink-tertiary">{t('config.panelDescription')}</span>
            <PanelPropertyList type={type} panel={panel} onChange={(panel) => onChange({ panel })} />
          </div>
        </Section>
      </div>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="flex flex-col gap-12">
      <h3 className="border-b border-line-hairline pb-6 type-ui text-small text-ink-primary">{title}</h3>
      {children}
    </section>
  )
}
