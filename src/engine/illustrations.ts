const xlink = 'http://www.w3.org/1999/xlink'
const raster = /^data:image\/(?:png|gif|jpe?g|webp);base64,[a-z0-9+/\s]+={0,2}$/iu
export function embeddedImage(url: string) {
  return raster.test(url)
}

// Foliate rewrites xlink:href to local blob URLs, but skips SVG 2 image[href].
// Normalize only those XML pages before its loader walks the resource graph.
export function svgReferences(source: string) {
  if (!/<image\b[^<>]*\shref\s*=/iu.test(source)) return source
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.querySelector('parsererror')) return source
  const images = doc.querySelectorAll('svg image[href]')
  if (!images.length) return source
  for (const image of images) {
    const href = image.getAttribute('href')
    if (href) image.setAttributeNS(xlink, 'xlink:href', href)
    image.removeAttribute('href')
  }
  return new XMLSerializer().serializeToString(doc)
}
