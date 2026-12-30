const TARGET = 200 * 1024

/** Shrinks a phone photo to about 200 KB so the free 1 GB of storage lasts. */
export async function compressImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(`"${file.name}" could not be read as a photo. Use a JPEG, PNG or WebP image.`)
  }
  let best: Blob | null = null
  for (const [maxSide, quality] of [[1800, 0.75], [1600, 0.65], [1400, 0.55], [1200, 0.5]]) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    best = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality))
    if (best && best.size <= TARGET) break
  }
  bitmap.close()
  if (!best) throw new Error(`"${file.name}" could not be compressed.`)
  return best
}
