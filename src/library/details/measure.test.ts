// @vitest-environment jsdom
import { File as NodeFile } from 'node:buffer'
import { expect, it, vi } from 'vitest'
import { formatSize, textLength } from './length'
import { estimateSections } from './measure'
import { plainTextStats } from './plainText'

it('英文连字符、缩写和省音符按一个词计，日文统计文字并跳过标点、空白', () => {
  expect(textLength('I’d rather re-read Alice’s first-ever story.', 'en')).toBe(6)
  expect(textLength(' 𠮷野へ、旅に出た。', 'ja')).toBe(7)
  expect([532, 1024, 1536, 1024 * 1024].map(formatSize)).toEqual(['532 B', '1 KB', '1.5 KB', '1 MB'])
})

it('纯文本使用正文标题计章，排除青空文库标记与注音', async ({ onTestFinished }) => {
  vi.stubGlobal('File', NodeFile)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const header =
    '書名\n著者\n---------------------\n【テキスト中に現れる記号について】\n---------------------\n'
  const body =
    '一［＃「一」は中見出し］\n猫《ねこ》がいる。\n二［＃「二」は中見出し］\n｜彼女《かのじょ》の本'
  const file = new File([header, body], 'a.txt')
  await expect(plainTextStats(file, 'ja')).resolves.toEqual({ length: 8, chapters: 2 })
  const novel = new File(['Chapter I\n', 'hello '.repeat(9000), '\nChapter II\nBye'], 'b.txt')
  await expect(plainTextStats(novel, 'en')).resolves.toEqual({ length: 9001, chapters: 2 })
})

it('正文统计跳过注音、隐藏内容、脚本和非线性章节，行内强调与正文合并', async () => {
  const doc = () =>
    new DOMParser().parseFromString(
      '<body><style>ignore</style><nav>menu</nav><p>T<em>w</em>o <ruby>words<rt>annotation</rt></ruby></p><p hidden>hidden</p><script>text</script></body>',
      'text/html',
    )
  const section = {
    id: 'one',
    cfi: 'fake',
    size: 100,
    load: vi.fn(),
    unload: vi.fn(),
    createDocument: vi.fn(async () => doc()),
  }
  const stats = await estimateSections(
    [section, { ...section, linear: 'no' }],
    'en',
    new AbortController().signal,
  )
  expect(stats).toBe(2)
  expect(section.load).not.toHaveBeenCalled()
  expect(section.createDocument).toHaveBeenCalledTimes(1)
})

it('大目录仅抽样三十二节，取消后停止读取后续章节', async () => {
  const controller = new AbortController()
  const doc = () => new DOMParser().parseFromString('<p>one two</p>', 'text/html')
  const section = {
    id: 'one',
    cfi: 'fake',
    size: 100,
    load: vi.fn(),
    unload: vi.fn(),
    createDocument: vi.fn(async () => doc()),
  }
  const novel = Array.from({ length: 2400 }, () => section)
  await expect(estimateSections(novel, 'en', controller.signal)).resolves.toBe(4800)
  expect(section.createDocument).toHaveBeenCalledTimes(32)
  section.createDocument.mockClear().mockImplementationOnce(async () => {
    controller.abort()
    return doc()
  })
  await expect(estimateSections(novel, 'en', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(section.createDocument).toHaveBeenCalledTimes(1)
})
