import { expect, it } from 'vitest'
import { verifyMobiHeader } from './mobi-header'

function joint() {
  const bytes = new Uint8Array(920)
  const table = new DataView(bytes.buffer)
  bytes.set(new TextEncoder().encode('BOOKMOBI'), 60)
  table.setUint16(76, 4)
  for (const [index, value] of [112, 432, 496, 816].entries()) table.setUint32(78 + index * 8, value)
  for (const position of [112, 496]) {
    const header = new DataView(bytes.buffer, position)
    header.setUint32(16, 0x4d4f4249)
    header.setUint32(20, 232)
    header.setUint16(8, 1)
    header.setUint32(36, position === 112 ? 6 : 8)
  }
  table.setUint32(112 + 128, 0x40)
  const exth = new DataView(bytes.buffer, 112 + 248)
  exth.setUint32(0, 0x45585448)
  exth.setUint32(4, 24)
  exth.setUint32(8, 1)
  exth.setUint32(12, 121)
  exth.setUint32(16, 12)
  exth.setUint32(20, 2)
  return { table, bytes, exth }
}

it('允许两份书头均未加密的混合版', async () => {
  await expect(verifyMobiHeader(new Blob([joint().bytes]))).resolves.toBeUndefined()
})

it.each([112, 496])('任一书头声明加密都在解压前拒绝，位置 %i', async (index) => {
  const { table, bytes } = joint()
  table.setUint16(index + 12, 2)
  await expect(verifyMobiHeader(new Blob([bytes]))).rejects.toThrow('已加密')
})

it('截断的文件和越界的记录表被拒绝', async () => {
  const { bytes, table } = joint()
  await expect(verifyMobiHeader(new Blob([bytes.slice(0, 800)]))).rejects.toThrow('结构异常')
  table.setUint32(86, 110)
  await expect(verifyMobiHeader(new Blob([bytes]))).rejects.toThrow('结构异常')
})

it('无效的混合版分界记录不得回退到其他书头', async () => {
  const { bytes, exth } = joint()
  exth.setUint32(20, 6)
  await expect(verifyMobiHeader(new Blob([bytes]))).rejects.toThrow('结构异常')
})
