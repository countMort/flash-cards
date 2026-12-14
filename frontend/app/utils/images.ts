export const IMAGE_ACCEPT = 'image/svg+xml,image/png,image/jpeg,image/webp,image/gif'
const MAX_SVG_BYTES = 1_500_000
const MAX_SIDE = 800

function readAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

/**
 * Turns a picked file into a data URL to store on the card.
 * SVGs are kept as they are. Photos are shrunk to at most 800px so the
 * database stays small.
 */
export async function imageFileToDataUrl(file: File): Promise<string> {
  if (!IMAGE_ACCEPT.split(',').includes(file.type)) {
    throw new Error('Please pick an SVG, PNG, JPEG, WebP or GIF image')
  }
  if (file.type === 'image/svg+xml') {
    if (file.size > MAX_SVG_BYTES) throw new Error('That SVG is too big (max 1.5 MB)')
    return readAsDataUrl(file)
  }
  if (file.type === 'image/gif' && file.size < 1_500_000) return readAsDataUrl(file)

  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 300_000) return readAsDataUrl(file)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', 0.85)
}

/** Shrinks a raster image data URL to a small WebP. SVGs are kept as they are. */
export async function shrinkDataUrl(dataUrl: string, maxSide = 512): Promise<string> {
  if (dataUrl.startsWith('data:image/svg+xml')) return dataUrl
  const blob = await (await fetch(dataUrl)).blob()
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', 0.85)
}
