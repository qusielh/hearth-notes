import { LibraryWindow } from './components/LibraryWindow'
import { NoteWindow } from './components/NoteWindow'
import { ToastProvider } from './ui/Toast'

/**
 * Main picks the surface through the query string: a floating note window is
 * loaded with ?window=note&id=<id>; the library is loaded with ?window=library
 * and any other URL falls back to it as well. A prewarmed note window adds
 * prewarm=1 and waits, hidden and empty, for main to deliver noteWindowStart.
 */
export function App(): React.JSX.Element {
  const params = new URLSearchParams(window.location.search)
  const isNote = params.get('window') === 'note'
  const noteId = params.get('id') ?? ''
  const prewarmed = isNote && params.get('prewarm') === '1'
  return (
    <ToastProvider>
      {isNote ? <NoteWindow noteId={noteId} prewarmed={prewarmed} /> : <LibraryWindow />}
    </ToastProvider>
  )
}
