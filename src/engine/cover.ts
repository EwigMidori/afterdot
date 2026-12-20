const MAX_DATA_URL = 100_000
const MAX_WIDTH = 312
const MAX_HEIGHT = 468

// SVG covers can refer to other resources. Only decode a local raster thumbnail
// and let the ordinary typeset cover handle books that lack one.
export async function raster(blob: Blob) {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const signature = String.fromCharCode(...bytes)
  return (
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (bytes[0] === 0x89 && signature.slice(1, 4) === 'PNG') ||
    signature.startsWith('GIF8') ||
    (signature.startsWith('RIFF') && signature.endsWith('WEBP'))
  )
}

export async function coverThumbnail(source: Blob | null, doc: Document) {
  if (!source?.size || !(await raster(source))) return
  const image = doc.createElement('img')
  const url = URL.createObjectURL(source)
  try {
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) return
    const canvas = doc.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return
    const scale = Math.min(MAX_WIDTH / image.naturalWidth, MAX_HEIGHT / image.naturalHeight, 1)
    for (const factor of [1, 0.75, 0.5]) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale * factor))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale * factor))
      context.imageSmoothingQuality = 'high'
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.82)
      if (data.length <= MAX_DATA_URL && data.startsWith('data:image/jpeg;base64,')) return data
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
