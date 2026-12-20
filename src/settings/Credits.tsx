import { useQuery } from '@tanstack/react-query'
import { BookOpen, CodeXml, FileText, Languages, Type } from 'lucide-react'
import { t } from '../language/pairs'
import { SettingsGroup, SettingsRow } from './SettingsRow'

export interface Notice {
  title: string
  path: string
}
const dictionaries = [
  { title: t('英汉词典', 'English–Chinese'), detail: 'MIT', path: 'dicts/en/LICENSE.txt' },
  { title: t('日汉词典', 'Japanese–Chinese'), detail: 'CC BY-SA 4.0', path: 'dicts/ja/LICENSE.txt' },
  { title: t('日英词典', 'Japanese–English'), detail: 'CC BY-SA 4.0', path: 'dicts/ja-en/LICENSE.txt' },
]

const materials = [
  { title: t('原著与样书', 'Books and samples'), icon: BookOpen, path: 'classics/SOURCES.txt' },
  { title: 'Source Serif 4', icon: Type, path: 'licenses/SourceSerif4-OFL.txt' },
  { title: 'Literata', icon: Type, path: 'fonts/Literata-OFL.txt' },
  { title: 'Noto Serif JP', icon: Type, path: 'fonts/NotoSerifJP-OFL.txt' },
]
const software = [
  { title: 'MPL 2.0', icon: FileText, path: 'licenses/MPL-2.0.txt' },
  {
    title: t('JavaScript 依赖', 'JavaScript dependencies'),
    icon: CodeXml,
    path: 'licenses/javascript-dependencies.txt',
  },
  { title: 'zip.js', icon: CodeXml, path: 'licenses/zip.js-LICENSE.txt' },
  { title: 'fflate', icon: CodeXml, path: 'licenses/foliate-fflate-LICENSE.txt' },
]

export function Credits({
  page,
  read,
}: {
  page: 'credits' | 'dictionaries'
  read: (notice: Notice) => void
}) {
  if (page === 'dictionaries')
    return (
      <>
        <SettingsGroup title={t('署名与许可全文', 'Credits and license notices')}>
          {dictionaries.map((item) => (
            <SettingsRow
              key={item.path}
              icon={Languages}
              label={item.title}
              detail={item.detail}
              onClick={() => read(item)}
            />
          ))}
        </SettingsGroup>
        <div className="about-note">
          <h3>ECDICT</h3>
          <p>
            {t(
              '英汉词典由 Linwei 的 ECDICT 整理而来，经过筛选、释义缩减和分级。',
              'English–Chinese entries are selected, shortened and graded from ECDICT by Linwei.',
            )}
          </p>
          <h3>{t('维基词典', 'Wiktionary')}</h3>
          <p>
            {t(
              '日汉和日英词典分别改编自中文、英文维基词典贡献者的内容，由 Kaikki.org 通过 Wiktextract 提取。日汉释义转为简体中文，日英词条合并了拼写变体。',
              'Japanese–Chinese and Japanese–English definitions are adapted from Chinese and English Wiktionary contributors via Kaikki.org and Wiktextract. Chinese glosses were converted to simplified Chinese and English entries combine spelling variants.',
            )}
          </p>
          <h3>{t('日语分级', 'JLPT levels')}</h3>
          <p>
            {t(
              '分级数据来自 Jonathan Waller 和 Bluskyo 的 JLPT_Vocabulary。详见日汉词典署名。',
              'Level data comes from Jonathan Waller and Bluskyo’s JLPT_Vocabulary. See the Japanese–Chinese credits.',
            )}
          </p>
        </div>
      </>
    )
  return (
    <>
      <div className="about-note">
        <h3>{t('开源阅读器', 'Open source reader')}</h3>
        <p>
          {t(
            '句末阅读器的开源代码采用 MPL 2.0 许可。感谢开源项目、字体作者及原著整理者。',
            'The open source Afterdot reader uses MPL 2.0. Thanks to the software contributors, type designers and editors of the source texts.',
          )}
        </p>
        <p>https://github.com/EwigMidori/afterdot</p>
      </div>
      <SettingsGroup title={t('软件许可', 'Software licenses')}>
        {software.map((item) => (
          <SettingsRow key={item.path} icon={item.icon} label={item.title} onClick={() => read(item)} />
        ))}
      </SettingsGroup>
      <SettingsGroup title={t('书籍与字体', 'Books and fonts')}>
        {materials.map((item) => (
          <SettingsRow key={item.path} icon={item.icon} label={item.title} onClick={() => read(item)} />
        ))}
      </SettingsGroup>
    </>
  )
}

export function LicenseText({ notice }: { notice: Notice }) {
  const text = useQuery({
    queryKey: ['license', notice.path],
    queryFn: async ({ signal }) => {
      const response = await fetch(new URL(notice.path, document.baseURI), { signal })
      if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
        throw new Error('Missing license file')
      return response.text()
    },
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  })
  if (text.isError)
    return (
      <div role="alert">
        {t('读取本地文件失败。', 'Could not open this local file.')}{' '}
        <button type="button" className="secondary" onClick={() => void text.refetch()}>
          {t('重试', 'Try again')}
        </button>
      </div>
    )
  if (text.isPending) return <p role="status">{t('正在读取…', 'Loading…')}</p>
  return <pre className="about-license">{text.data}</pre>
}
