import { BookFormatError } from './book'
import { maxFileSize } from './limits'

function invalid(): never {
  throw new BookFormatError('MOBI 或 AZW3 文件结构异常，请确认文件完整。')
}

// EXTH field 121 points to the second header in joint MOBI6/KF8 editions.
function boundary(header: DataView) {
  if (!(header.getUint32(128) & 0x40)) return
  const start = 16 + header.getUint32(20)
  if (start + 12 > header.byteLength || header.getUint32(start) !== 0x45585448) invalid()
  const end = start + header.getUint32(start + 4)
  const count = header.getUint32(start + 8)
  if (end > header.byteLength || count > 10000) invalid()
  let next: number | undefined
  let offset = start + 12
  for (let i = 0; i < count; i++) {
    if (offset + 8 > end) invalid()
    const length = header.getUint32(offset + 4)
    if (length < 8 || offset + length > end) invalid()
    if (header.getUint32(offset) === 121) {
      if (length !== 12) invalid()
      next = header.getUint32(offset + 8)
    }
    offset += length
  }
  return next
}

export async function verifyMobiHeader(file: Blob) {
  if (file.size > maxFileSize || file.size < 94) invalid()
  const head = new DataView(await file.slice(0, 78).arrayBuffer())
  if (head.getUint32(60) !== 0x424f4f4b || head.getUint32(64) !== 0x4d4f4249) invalid()
  const count = head.getUint16(76)
  const start = 78 + count * 8
  if (count < 2 || start > file.size) invalid()
  const table = new DataView(await file.slice(78, start).arrayBuffer())
  const offsets: number[] = []
  for (let i = 0; i < count; i++) {
    const at = table.getUint32(i * 8)
    if (at < (offsets.at(-1) ?? start) || at > file.size) invalid()
    offsets.push(at)
  }
  offsets.push(file.size)
  const inspect = async (index: number) => {
    if (index >= count || offsets[index + 1] - offsets[index] < 248) invalid()
    const header = new DataView(await file.slice(offsets[index], offsets[index + 1]).arrayBuffer())
    if (header.getUint32(16) !== 0x4d4f4249) invalid()
    if (header.getUint16(12)) throw new BookFormatError('这本书已加密，请选择无 DRM 的 MOBI 或 AZW3 文件。')
    const records = header.getUint16(8)
    if (!records || index + records >= count) invalid()
    if (header.getUint32(4) > maxFileSize) throw new BookFormatError('书籍解压后的正文超过 128 MB。')
    return header
  }
  const first = await inspect(0)
  if (first.getUint32(36) >= 8) return
  const second = boundary(first)
  if (second !== undefined && second !== 0xffffffff) {
    if (second <= first.getUint16(8) || (await inspect(second)).getUint32(36) < 8) invalid()
  }
}
