import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC } from '../shared/channels'
import type {
  AppInfo,
  BootstrapData,
  CreateNoteInput,
  HearthApi,
  Note,
  NoteSummary,
  NoteUpdate,
  Unsubscribe
} from '../shared/types'

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke(channel, ...args) as Promise<T>
}

function subscribe<T extends unknown[]>(channel: string, callback: (...args: T) => void): Unsubscribe {
  const listener = (_event: IpcRendererEvent, ...args: T): void => {
    callback(...args)
  }
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: HearthApi = {
  bootstrap: () => invoke<BootstrapData>(IPC.bootstrap),
  getNote: (id: string) => invoke<Note>(IPC.getNote, id),
  createNote: (input?: CreateNoteInput) => invoke<NoteSummary>(IPC.createNote, input ?? {}),
  updateNote: (id: string, patch: NoteUpdate) => invoke<NoteSummary>(IPC.updateNote, id, patch),
  deleteNote: (id: string) => invoke<void>(IPC.deleteNote, id),
  detachFromDrag: (id: string) => invoke<boolean>(IPC.detachFromDrag, id),
  prewarmNoteWindow: (id: string) => invoke<void>(IPC.prewarmNoteWindow, id),
  cancelPrewarmedWindow: (id: string) => invoke<void>(IPC.cancelPrewarmedWindow, id),
  noteWindowReady: () => invoke<void>(IPC.noteWindowReady),
  openNoteWindow: (id: string) => invoke<void>(IPC.openNoteWindow, id),
  focusNoteWindow: (id: string) => invoke<void>(IPC.focusNoteWindow, id),
  returnToLibrary: (id: string) => invoke<void>(IPC.returnToLibrary, id),
  createFloatingNote: () => invoke<void>(IPC.createFloatingNote),
  saveAttachment: (noteId: string, data: ArrayBuffer, mime: string) =>
    invoke<{ url: string }>(IPC.saveAttachment, noteId, data, mime),
  openExternal: (url: string) => invoke<void>(IPC.openExternal, url),
  openLibrary: () => invoke<void>(IPC.openLibrary),
  openDataFolder: () => invoke<void>(IPC.openDataFolder),
  getAppInfo: () => invoke<AppInfo>(IPC.appInfo),
  setSelectedNote: (id: string | null) => invoke<void>(IPC.setSelectedNote, id),
  closeWindow: () => invoke<void>(IPC.closeWindow),
  onNotesChanged: (callback) => subscribe<[NoteSummary[]]>(IPC.notesChanged, callback),
  onFloatingChanged: (callback) => subscribe<[string[]]>(IPC.floatingChanged, callback),
  onLibrarySelectNote: (callback) => subscribe<[string]>(IPC.librarySelectNote, callback),
  onNoteWindowStart: (callback) => subscribe<[Note]>(IPC.noteWindowStart, callback),
  onNoteReturned: (callback) => subscribe<[Note]>(IPC.noteReturned, callback),
  onNoteClosing: (callback) => subscribe<[]>(IPC.noteClosing, callback),
  onFlushRequest: (handler) => {
    const listener = async (): Promise<void> => {
      try {
        await handler()
      } catch (error) {
        console.error('Hearth could not flush the current window.', error)
      } finally {
        // Main always receives an acknowledgement so a close can never hang on a failed save.
        ipcRenderer.send(IPC.flushDone)
      }
    }
    ipcRenderer.on(IPC.flushRequest, listener)
    return () => {
      ipcRenderer.removeListener(IPC.flushRequest, listener)
    }
  }
}

contextBridge.exposeInMainWorld('hearth', Object.freeze(api))
