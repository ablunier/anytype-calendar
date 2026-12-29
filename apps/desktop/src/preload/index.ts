import { electronAPI } from '@electron-toolkit/preload'
import { type CalendarApi, IpcChannel } from '@shared/ipc'
import { contextBridge, type IpcRendererEvent, ipcRenderer } from 'electron'

/** The `onChange` of a state main pushes on `channel`; returns the unsubscribe. */
function subscribe<T>(channel: string) {
  return (listener: (value: T) => void): (() => void) => {
    const forward = (_event: IpcRendererEvent, value: T): void => listener(value)
    ipcRenderer.on(channel, forward)
    return () => {
      ipcRenderer.removeListener(channel, forward)
    }
  }
}

const api: CalendarApi = {
  session: {
    get: () => ipcRenderer.invoke(IpcChannel.sessionGet),
    onChange: subscribe(IpcChannel.sessionChanged),
  },
  auth: {
    start: () => ipcRenderer.invoke(IpcChannel.authStart),
    submitCode: (code) => ipcRenderer.invoke(IpcChannel.authSubmitCode, code),
    enterKey: () => ipcRenderer.invoke(IpcChannel.authEnterKey),
    submitApiKey: (apiKey) => ipcRenderer.invoke(IpcChannel.authSubmitApiKey, apiKey),
    stepBack: () => ipcRenderer.invoke(IpcChannel.authStepBack),
    signOut: () => ipcRenderer.invoke(IpcChannel.authSignOut),
    copyKey: () => ipcRenderer.invoke(IpcChannel.authCopyKey),
  },
  schema: {
    get: () => ipcRenderer.invoke(IpcChannel.schemaGet),
    onChange: subscribe(IpcChannel.schemaChanged),
    sync: () => ipcRenderer.invoke(IpcChannel.schemaSync),
  },
  schemaSelection: {
    get: () => ipcRenderer.invoke(IpcChannel.schemaSelectionGet),
    onChange: subscribe(IpcChannel.schemaSelectionChanged),
    save: (selection) => ipcRenderer.invoke(IpcChannel.schemaSelectionSave, selection),
  },
  events: {
    get: () => ipcRenderer.invoke(IpcChannel.eventsGet),
    onChange: subscribe(IpcChannel.eventsChanged),
    showSpan: (span) => ipcRenderer.invoke(IpcChannel.eventsShowSpan, span),
    reschedule: (request) => ipcRenderer.invoke(IpcChannel.eventsReschedule, request),
    create: (request) => ipcRenderer.invoke(IpcChannel.eventsCreate, request),
    setDone: (request) => ipcRenderer.invoke(IpcChannel.eventsSetDone, request),
  },
  feeds: {
    get: () => ipcRenderer.invoke(IpcChannel.feedsGet),
    onChange: subscribe(IpcChannel.feedsChanged),
    add: (request) => ipcRenderer.invoke(IpcChannel.feedsAdd, request),
    edit: (request) => ipcRenderer.invoke(IpcChannel.feedsEdit, request),
    remove: (id) => ipcRenderer.invoke(IpcChannel.feedsRemove, id),
    reorder: (ids) => ipcRenderer.invoke(IpcChannel.feedsReorder, ids),
    refresh: () => ipcRenderer.invoke(IpcChannel.feedsRefresh),
  },
  theme: {
    get: () => ipcRenderer.invoke(IpcChannel.themeGet),
    onChange: subscribe(IpcChannel.themeChanged),
    save: (theme) => ipcRenderer.invoke(IpcChannel.themeSave, theme),
  },
  language: {
    get: () => ipcRenderer.invoke(IpcChannel.languageGet),
    onChange: subscribe(IpcChannel.languageChanged),
    save: (language) => ipcRenderer.invoke(IpcChannel.languageSave, language),
  },
  weekNumbers: {
    get: () => ipcRenderer.invoke(IpcChannel.weekNumbersGet),
    onChange: subscribe(IpcChannel.weekNumbersChanged),
    save: (shown) => ipcRenderer.invoke(IpcChannel.weekNumbersSave, shown),
  },
  calendarVisibility: {
    get: () => ipcRenderer.invoke(IpcChannel.calendarVisibilityGet),
    onChange: subscribe(IpcChannel.calendarVisibilityChanged),
    save: (visibility) => ipcRenderer.invoke(IpcChannel.calendarVisibilitySave, visibility),
  },
  weekStart: {
    get: () => ipcRenderer.invoke(IpcChannel.weekStartGet),
    onChange: subscribe(IpcChannel.weekStartChanged),
    save: (day) => ipcRenderer.invoke(IpcChannel.weekStartSave, day),
  },
  timeFormat: {
    get: () => ipcRenderer.invoke(IpcChannel.timeFormatGet),
    onChange: subscribe(IpcChannel.timeFormatChanged),
    save: (format) => ipcRenderer.invoke(IpcChannel.timeFormatSave, format),
  },
  calendarView: {
    get: () => ipcRenderer.invoke(IpcChannel.calendarViewGet),
    onChange: subscribe(IpcChannel.calendarViewChanged),
    save: (view) => ipcRenderer.invoke(IpcChannel.calendarViewSave, view),
  },
  agendaDays: {
    get: () => ipcRenderer.invoke(IpcChannel.agendaDaysGet),
    onChange: subscribe(IpcChannel.agendaDaysChanged),
    save: (days) => ipcRenderer.invoke(IpcChannel.agendaDaysSave, days),
  },
  update: {
    get: () => ipcRenderer.invoke(IpcChannel.updateGet),
    onChange: subscribe(IpcChannel.updateChanged),
    dismiss: () => ipcRenderer.invoke(IpcChannel.updateDismiss),
    openRelease: () => ipcRenderer.invoke(IpcChannel.updateOpenRelease),
  },
  shell: {
    openObject: (objectId, spaceId) => ipcRenderer.invoke(IpcChannel.shellOpenObject, objectId, spaceId),
    openLink: (link) => ipcRenderer.invoke(IpcChannel.shellOpenLink, link),
  },
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-expect-error (define in dts)
  window.electron = electronAPI
  // @ts-expect-error (define in dts)
  window.api = api
}
