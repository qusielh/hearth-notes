import { MAX_ATTACHMENT_BYTES } from '@shared/attachments'

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export type AcceptedImageType = (typeof ACCEPTED_IMAGE_TYPES)[number]

const MAX_INPUT_BYTES = 25 * 1024 * 1024
const MAX_GIF_BYTES = 8 * 1024 * 1024
const MAX_DIMENSION = 1800
const WEBP_QUALITY = 0.86
const JPEG_FALLBACK_QUALITY = 0.9

export interface ProcessedImage {
  data: ArrayBuffer
  mime: 'image/webp' | 'image/jpeg' | 'image/gif'
  alt: string
}

function isAcceptedType(type: string): type is AcceptedImageType {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type)
}

function altFromFilename(name: string): string {
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return (base || 'Image').slice(0, 120)
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality)
    } catch {
      resolve(null)
    }
  })
}

/**
 * Validates an image, keeps GIFs animated, and re-encodes everything else to a
 * bounded WebP so notes never carry a 20MP camera file into the JSON or the UI.
 * SVG is rejected deliberately: it can carry script.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (file.type === 'image/svg+xml') {
    throw new Error('SVG images are not supported. Use PNG, JPEG, WebP, or GIF.')
  }
  if (!isAcceptedType(file.type)) {
    throw new Error('That file is not a supported image. Use PNG, JPEG, WebP, or GIF.')
  }
  if (file.size === 0) {
    throw new Error('That image file is empty.')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('That image is larger than 25MB. Choose a smaller one.')
  }

  const alt = altFromFilename(file.name)

  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF_BYTES) {
      throw new Error('GIFs need to be 8MB or smaller to stay animated.')
    }
    return { data: await file.arrayBuffer(), mime: 'image/gif', alt }
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('That image could not be read. It may be damaged or use an unsupported format.')
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / bitmap.width, MAX_DIMENSION / bitmap.height)
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Hearth could not prepare that image on this PC.')
    }
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY)
    let mime: 'image/webp' | 'image/jpeg' = 'image/webp'
    if (!blob || blob.type !== 'image/webp' || blob.size === 0) {
      blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_FALLBACK_QUALITY)
      mime = 'image/jpeg'
    }
    if (!blob) {
      throw new Error('Hearth could not encode that image.')
    }
    if (blob.size > MAX_ATTACHMENT_BYTES) {
      throw new Error('That image is too large to attach (15MB maximum after processing).')
    }
    return { data: await blob.arrayBuffer(), mime, alt }
  } finally {
    bitmap.close()
  }
}

export interface UploadedImage {
  url: string
  alt: string
}

/** Processes one image and stores it through main, returning the safe protocol URL. */
export async function uploadImage(noteId: string, file: File): Promise<UploadedImage> {
  const processed = await processImageFile(file)
  const saved = await window.hearth.saveAttachment(noteId, processed.data, processed.mime)
  return { url: saved.url, alt: processed.alt }
}

/** Pulls image files out of a paste or drop payload without swallowing text drags. */
export function imageFilesFromDataTransfer(data: DataTransfer | null): File[] {
  if (!data) {
    return []
  }
  const files: File[] = []
  if (data.files && data.files.length > 0) {
    for (const file of Array.from(data.files)) {
      if (file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        files.push(file)
      }
    }
    return files
  }
  for (const item of Array.from(data.items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        files.push(file)
      }
    }
  }
  return files
}
