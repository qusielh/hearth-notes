import type { NoteColor, NoteOutline } from './types'

export interface ToneMeta {
  label: string
  /** Base colour for the native title-bar overlay so window controls blend into the note. */
  overlay: string
  /** Base colour painted behind the floating window on first paint. */
  window: string
  /** Plain colour name shown in the tone picker tooltip. */
  description: string
}

export const TONE_META: Record<NoteColor, ToneMeta> = {
  mist: {
    label: 'Mist',
    overlay: '#131a21',
    window: '#0f141a',
    description: 'Blue-grey'
  },
  rose: {
    label: 'Rosewood',
    overlay: '#1e1315',
    window: '#181012',
    description: 'Dusty pink'
  },
  sage: {
    label: 'Sage',
    overlay: '#131b15',
    window: '#101611',
    description: 'Muted green'
  },
  sky: {
    label: 'Rain Sky',
    overlay: '#111922',
    window: '#0e151c',
    description: 'Muted blue'
  },
  lavender: {
    label: 'Lavender',
    overlay: '#191522',
    window: '#14111b',
    description: 'Soft violet'
  },
  clay: {
    label: 'Terracotta',
    overlay: '#1e1511',
    window: '#18110e',
    description: 'Warm terracotta'
  },
  cocoa: {
    label: 'Cocoa',
    overlay: '#17110e',
    window: '#120d0b',
    description: 'Dark brown'
  },
  moon: {
    label: 'Moon',
    overlay: '#16171b',
    window: '#121317',
    description: 'Neutral grey'
  }
}

export interface OutlineMeta {
  label: string
  description: string
}

export const OUTLINE_META: Record<NoteOutline, OutlineMeta> = {
  soft: {
    label: 'Soft',
    description: '1 px solid border'
  },
  stitched: {
    label: 'Stitched',
    description: '1 px dashed border'
  },
  double: {
    label: 'Double',
    description: '3 px double border'
  },
  bare: {
    label: 'Bare',
    description: 'No border'
  }
}
