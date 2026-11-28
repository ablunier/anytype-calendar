import { registerAuthIpc } from './auth/auth-ipc'
import type { CalendarServices } from './composition'
import { registerEventsIpc } from './events/events-ipc'
import { registerFeedsIpc } from './feeds/feeds-ipc'
import type { CalendarIpcRegistrar } from './platform'
import { registerPreferencesIpc } from './preferences/preference-ipc'
import { registerSchemaIpc } from './schema/schema-ipc'
import { registerShellIpc } from './shell/shell-ipc'
import { registerUpdateIpc } from './updates/update-ipc'

/** What the IPC handlers hand to the OS, in place of Electron's `clipboard` and `shell`. */
export interface CalendarShell {
  writeClipboard(text: string): void
  openExternal(url: string): Promise<void>
}

export function registerCalendarIpc(
  ipc: CalendarIpcRegistrar,
  { auth, schema, events, feeds, preferences, updates }: CalendarServices,
  { writeClipboard, openExternal }: CalendarShell,
): void {
  registerAuthIpc(ipc, writeClipboard, auth)
  registerSchemaIpc(ipc, schema)
  registerEventsIpc(ipc, events, { ...auth, ...schema })
  registerFeedsIpc(ipc, feeds)
  registerPreferencesIpc(ipc, preferences)
  registerShellIpc(ipc, openExternal)
  registerUpdateIpc(ipc, openExternal, updates)
}
