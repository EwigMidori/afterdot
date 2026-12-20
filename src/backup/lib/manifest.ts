import { z } from 'zod'
import { languages } from '../../language/courses'
import { type Book, librarySchema, settings } from '../../library/data'
import { studyCacheSchema } from './cache'

export const limits = {
  archive: 512 * 1024 * 1024,
  book: 128 * 1024 * 1024,
  manifest: 32 * 1024 * 1024,
  entries: 2048,
} as const

export class BackupError extends Error {
  constructor(
    readonly kind: 'archive' | 'version' | 'size' | 'source' | 'restore' | 'rollback' | 'destination',
    options?: ErrorOptions,
  ) {
    super(kind, options)
  }
}

export const messages = {
  archive: '备份缺少文件或数据已损坏，请选择完整的 Afterdot 备份。',
  version: '这个备份版本与当前应用不兼容，请检查应用版本。',
  size: '备份最多 512 MB，可含 2046 本书。每本书最多 128 MB，档案和缓存合计最多 32 MB。',
  source: '读取本机书库失败，请确认原书仍可打开后重试。',
  restore: '恢复失败，已保留原数据。请检查剩余存储空间后重试。',
  rollback: '书库保留了原数据。设置或查询缓存回退失败，请检查本机存储。',
  destination: '备份保存失败，请检查存储空间，选择可写的 ZIP 文件位置后重试。',
} satisfies Record<BackupError['kind'], string>

const identity = z.object({ format: z.literal('Afterdot'), version: z.int().positive() })
const validId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
// A missing device preference can use a default at startup. A complete archive
// must contain the actual preferences before it may replace another device.
const fields = settings.shape
const course = fields.study.removeCatch().shape.en.removeCatch().shape
const preferences = settings.extend({
  columns: fields.columns.removeCatch(),
  study: z.record(
    languages,
    z.object({
      level: course.level.removeCatch(),
      automatic: course.automatic.removeCatch(),
    }),
  ),
  pure: fields.pure.removeCatch(),
  inlineGloss: fields.inlineGloss.removeCatch(),
  furigana: fields.furigana.removeCatch(),
  online: fields.online.removeCatch(),
  theme: fields.theme.removeCatch(),
  typography: fields.typography.removeCatch(),
  mode: fields.mode.removeCatch(),
  fontSize: fields.fontSize.removeCatch(),
  flow: fields.flow.removeCatch(),
  profile: languages,
})
const profile = librarySchema.safeExtend({ familiar: librarySchema.shape.familiar.removeDefault() })
const manifest = identity.extend({
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  preferences,
  last: validId.nullable(),
  libraries: z.strictObject({ en: profile, ja: profile }),
  cache: studyCacheSchema,
})
export type Manifest = z.infer<typeof manifest>
export interface Preview {
  info: Manifest
  files: Map<string, File>
}

export function readManifest(value: unknown): Manifest {
  const kind = identity.safeParse(value)
  if (kind.success && kind.data.version !== 1) throw new BackupError('version')
  const info = manifest.parse(value)
  const ids = new Set<string>()
  for (const lang of languages.options) {
    const library = info.libraries[lang]
    for (const book of library.books) {
      if (ids.has(book.id) || book.profile !== lang) throw new BackupError('archive')
      ids.add(book.id)
    }
  }
  if (ids.size + 2 > limits.entries) throw new BackupError('size')
  if (
    info.last !== null &&
    !info.libraries[info.preferences.profile].books.some((book) => book.id === info.last)
  )
    throw new BackupError('archive')
  return info
}

export function bookPath(book: Book) {
  return `books/${book.id}.${book.format}`
}

export const description = `Afterdot / 句末 · 整机备份 v1

afterdot.json 是 UTF-8 格式的完整数据文件。libraries.en 和 libraries.ja 分别保存英语和日语档案。
books 中的每本书用 id 标识。books/<id>.<format> 是它的原文件，包含内置试读。
progress 为 0 到 1 的阅读进度，cfi 为书内位置，bookmarks 为书签。
words 中的 term、meaning、sentence、translation 分别表示表达、释义、原句和句译。
memory 和 history 保存复习计划与历史，familiar 为导入的熟词。
preferences 保存设置，last 为打开中的书籍，cache 保存已缓存的查询语境与结果。
日期使用 ISO 8601，数字时间戳以 Unix 毫秒为单位。
请妥善保管备份，文件中的正文和学习记录可直接读取。

恢复时请使用 Afterdot 导出的原始 ZIP 文件。
`
