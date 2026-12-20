export function encodeFilePart(data: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'))
    reader.onabort = () => reject(new Error('已中止读取文件'))
    reader.onload = () => {
      const value = reader.result
      if (typeof value !== 'string' || !value.includes(',')) reject(new Error('文件分块编码失败'))
      else resolve(value.slice(value.indexOf(',') + 1))
    }
    reader.readAsDataURL(data)
  })
}
