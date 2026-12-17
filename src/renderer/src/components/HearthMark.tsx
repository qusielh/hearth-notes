import { useId } from 'react'

interface HearthMarkProps {
  size?: number
  badge?: boolean
  className?: string
}

/**
 * The in-app Hearth mark: the same mug language as the executable and tray icons,
 * drawn inline so it stays crisp at any size and inherits nothing from the network.
 */
export function HearthMark({ size = 28, badge = true, className }: HearthMarkProps): React.JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const bgId = `hearth-bg-${uid}`
  const mugId = `hearth-mug-${uid}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a3440" />
          <stop offset="0.55" stopColor="#1a2129" />
          <stop offset="1" stopColor="#10151b" />
        </linearGradient>
        <linearGradient id={mugId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b6c8da" />
          <stop offset="1" stopColor="#6d87a0" />
        </linearGradient>
      </defs>
      {badge ? (
        <>
          <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
          <rect
            x="3"
            y="3"
            width="58"
            height="58"
            rx="15"
            fill="none"
            stroke="#dbe7f3"
            strokeOpacity="0.16"
            strokeWidth="1.4"
          />
        </>
      ) : null}
      <g fill="none" stroke="#cbd8e5" strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
        <path d="M25.5 24.5 C23 21 27 19 25.5 15 C24.7 12.9 24.7 11.8 25.4 10.5" />
        <path d="M34 24.5 C31.5 21 35.5 19 34 15 C33.2 12.9 33.2 11.8 33.9 10.5" />
      </g>
      <path
        d="M43 30 H45.4 C49.5 30 52 33 52 36.5 C52 40.2 49.4 43 45.4 43 H42"
        fill="none"
        stroke="#8ea7bf"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M17 29 H43 V40.5 C43 46.6 38.2 51 31.5 51 C24.8 51 17 46.6 17 40.5 Z"
        fill={`url(#${mugId})`}
      />
      <ellipse cx="30" cy="29" rx="13.2" ry="3.4" fill="#d5e1ec" />
      <ellipse cx="30" cy="29.4" rx="9.6" ry="2.1" fill="#1c2836" />
      <path
        d="M30 31.4 C28.8 30.5 28.4 29.5 29.1 29 C29.6 28.6 30 29 30 29.4 C30 29 30.4 28.6 30.9 29 C31.6 29.5 31.2 30.5 30 31.4 Z"
        fill="#bfd0e0"
        opacity="0.9"
      />
      {badge ? <circle cx="49" cy="16" r="2" fill="#cfdce8" opacity="0.9" /> : null}
    </svg>
  )
}

/** A larger, softer mug scene for empty shelves and quiet rooms. */
export function MugScene({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 200 150"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <ellipse cx="100" cy="128" rx="58" ry="9" fill="rgba(0, 0, 0, 0.28)" />
      <g stroke="var(--tone-accent)" strokeWidth="4" strokeLinecap="round" opacity="0.55">
        <path d="M82 54 C74 44 88 38 82 26 C80 21 80 18 82 14" />
        <path d="M104 54 C96 44 110 38 104 26 C102 21 102 18 104 14" />
      </g>
      <path
        d="M136 76 H144 C156 76 164 84 164 94 C164 105 156 112 144 112 H134"
        stroke="var(--tone-accent)"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.75"
      />
      <path
        d="M56 72 H136 V96 C136 114 121 126 96 126 C71 126 56 114 56 96 Z"
        fill="var(--tone-card-a)"
        stroke="var(--tone-line-strong)"
        strokeWidth="2.5"
      />
      <ellipse cx="96" cy="72" rx="40" ry="10" fill="var(--tone-card-b)" stroke="var(--tone-line-strong)" strokeWidth="2.5" />
      <ellipse cx="96" cy="73" rx="30" ry="6.5" fill="#1c2836" />
      <path
        d="M96 79 C90 74 88 69 92 66.5 C95 64.5 96 67 96 69 C96 67 97 64.5 100 66.5 C104 69 102 74 96 79 Z"
        fill="var(--tone-accent)"
        opacity="0.8"
      />
      <path d="M70 88 V96 C70 106 76 113 84 118" stroke="rgba(228, 238, 248, 0.28)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
