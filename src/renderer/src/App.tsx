import { LibraryWindow } from './components/LibraryWindow'
import { ToastProvider } from './ui/Toast'

/** Main loads the library window with no query string. */
export function App(): React.JSX.Element {
  return (
    <ToastProvider>
      <LibraryWindow />
    </ToastProvider>
  )
}
