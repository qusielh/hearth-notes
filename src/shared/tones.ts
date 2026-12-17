import type { NoteColor, NoteOutline } from './types'

export interface ToneMeta {
  label: string
  /** Base colour for the native title-bar overlay so window controls blend into the note. */
  overlay: string
  /** Broad room colour used behind the window on first paint. */
  window: string
  description: string
}

export const TONE_META: Record<NoteColor, ToneMeta> = {
  mist: {
    label: 'Mist',
    overlay: '#131a21',
    window: '#0f141a',
    description: 'Quiet blue-grey calm'
  },
  rose: {
    label: 'Rosewood',
    overlay: '#1e1315',
    window: '#181012',
    description: 'Dusty pink and warm clay'
  },
  sage: {
    label: 'Sage',
    overlay: '#131b15',
    window: '#101611',
    description: 'Quiet garden green'
  },
  sky: {
    label: 'Rain Sky',
    overlay: '#111922',
    window: '#0e151c',
    description: 'Muted blue evening'
  },
  lavender: {
    label: 'Lavender',
    overlay: '#191522',
    window: '#14111b',
    description: 'Soft violet dusk'
  },
  clay: {
    label: 'Terracotta',
    overlay: '#1e1511',
    window: '#18110e',
    description: 'Baked earth and ember'
  },
  cocoa: {
    label: 'Cocoa',
    overlay: '#17110e',
    window: '#120d0b',
    description: 'Deep chocolate calm'
  },
  moon: {
    label: 'Moon',
    overlay: '#16171b',
    window: '#121317',
    description: 'Cool parchment grey'
  }
}

export interface OutlineMeta {
  label: string
  description: string
}

export const OUTLINE_META: Record<NoteOutline, OutlineMeta> = {
  soft: {
    label: 'Soft',
    description: 'A single quiet border'
  },
  stitched: {
    label: 'Stitched',
    description: 'A dashed seam around the note'
  },
  double: {
    label: 'Double',
    description: 'A double-line frame for special notes'
  },
  bare: {
    label: 'Bare',
    description: 'No border, just colour and shadow'
  }
}
