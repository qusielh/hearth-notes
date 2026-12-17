import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastInput {
  tone?: ToastTone
  title: string
  description?: string
  action?: ToastAction
  duration?: number
}

interface ToastRecord extends ToastInput {
  id: number
}

interface ToastContextValue {
  toast: (input: ToastInput) => void
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const MAX_TOASTS = 3

/** Small bottom-centre notices; errors may carry one retry action. */
export function ToastProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [toasts, setToasts] = useState<ToastRecord[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, number>())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++
      const duration = input.duration ?? (input.tone === 'error' ? 6000 : 4200)
      setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { ...input, id }])
      const timer = window.setTimeout(() => {
        timers.current.delete(id)
        setToasts((current) => current.filter((item) => item.id !== id))
      }, duration)
      timers.current.set(id, timer)
    },
    []
  )

  useEffect(() => {
    const active = timers.current
    return () => {
      for (const timer of active.values()) {
        window.clearTimeout(timer)
      }
      active.clear()
    }
  }, [])

  const value = useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => {
          const tone = item.tone ?? 'info'
          const Icon = tone === 'error' ? CircleAlert : tone === 'success' ? CheckCircle2 : Info
          return (
            <div key={item.id} className={`toast toast-${tone}`} role="status">
              <span className="toast-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <div className="toast-body">
                <div className="toast-title">{item.title}</div>
                {item.description ? <div className="toast-desc">{item.description}</div> : null}
              </div>
              {item.action ? (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    dismiss(item.id)
                    item.action?.onClick()
                  }}
                >
                  {item.action.label}
                </button>
              ) : null}
              <button
                type="button"
                className="toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
              >
                <X size={15} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider.')
  }
  return context
}
