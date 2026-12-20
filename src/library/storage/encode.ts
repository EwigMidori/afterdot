import { t } from '../../language/pairs'

export function encodeFilePart(data: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error(t('读取文件失败', 'Could not read the file.')))
    reader.onabort = () => reject(new Error(t('已中止读取文件', 'Reading was cancelled.')))
    reader.onload = () => {
      const value = reader.result
      if (typeof value !== 'string' || !value.includes(','))
        reject(new Error(t('文件分块编码失败', 'Could not encode the file chunk.')))
      else resolve(value.slice(value.indexOf(',') + 1))
    }
    reader.readAsDataURL(data)
  })
}
