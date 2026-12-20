import { strToU8, zipSync } from 'fflate'

// 12 volumes, 10 parts per volume and 20 real spine documents per part.
// Some groups are labels, others point to a readable section.
export function nestedBook() {
  const xml = 'http://www.w3.org/1999/xhtml'
  const files: Record<string, Uint8Array> = {
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
  }
  let manifest = ''
  let spine = ''
  let contents = ''
  let chapter = 0
  for (let volume = 1; volume <= 12; volume++) {
    contents += `<li><span>Volume ${volume}</span><ol>`
    for (let part = 1; part <= 10; part++) {
      contents += `<li><span>Part ${volume} · ${part}</span><ol>`
      for (let item = 1; item <= 20; item++) {
        chapter++
        const id = `c${chapter}`
        const title = `Chapter ${chapter}`
        const subtitle = item === 19 ? ' — The long journey from the mountains to the city by the river' : ''
        manifest += `<item href="${id}.xhtml" id="${id}" media-type="application/xhtml+xml"/>`
        spine += `<itemref idref="${id}"/>`
        contents += `<li><a href="${id}.xhtml">${title}${subtitle}</a>`
        if (item === 20) {
          contents += `<ol><li><a href="${id}.xhtml#notes">Notes ${chapter}</a></li></ol>`
        }
        contents += '</li>'
        files[`${id}.xhtml`] = strToU8(
          `<html xmlns="${xml}"><head><title>${title}</title></head><body><h2>${title}</h2><p>The road goes on.</p><p id="notes">Notes ${chapter}</p></body></html>`,
        )
      }
      contents += '</ol></li>'
    }
    contents += '</ol></li>'
  }
  files['book.opf'] = strToU8(
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">nested</dc:identifier><dc:title>The Collected Journeys</dc:title></metadata>
    <manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>${manifest}</manifest>
    <spine>${spine}</spine></package>`,
  )
  files['nav.xhtml'] = strToU8(
    `<html xmlns="${xml}" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${contents}</ol></nav></body></html>`,
  )
  return Buffer.from(zipSync(files, { level: 0 }))
}
