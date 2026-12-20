import { Check, Download, FileUp, X } from 'lucide-react'
import { useRef } from 'react'
import type { Language } from '../../language/courses'
import { type ReadingFace, readingFont } from './catalog'
import { useFontInstall } from './useFontInstall'
import { useFontResource } from './useReadingFont'
import './font-choices.css'

interface Props {
  profile: Language
  face: ReadingFace
  select: (face: ReadingFace) => void
}

const labels = {
  en: {
    original: '原书',
    serif: 'Source Serif 4',
    literata: 'Literata',
    sans: '无衬线',
    noto: 'Noto Serif JP',
    custom: '本地字体',
  },
  ja: {
    original: '原书',
    serif: '明朝体',
    sans: '黑体',
    literata: 'Literata',
    noto: 'Noto Serif JP',
    custom: '本地字体',
  },
} as const
export function FontChoices(props: Props) {
  return <FontList key={props.profile} {...props} />
}

function FontList({ face, profile, select }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const local = useFontResource(profile, 'custom')
  const noto = useFontResource(profile, profile === 'ja' ? 'noto' : undefined)
  const { stop, save, pending, error } = useFontInstall(profile, select)
  const choose = (id: ReadingFace) => {
    stop()
    if (id === 'noto' && !noto.url) void save('noto')
    else if (id === 'custom' && !local.url) fileInput.current?.click()
    else select(id)
  }
  const entries =
    profile === 'ja'
      ? (['original', 'serif', 'sans', 'noto', 'custom'] as const)
      : (['original', 'serif', 'literata', 'sans', 'custom'] as const)
  return (
    <div className="font-choices">
      {entries.map((id) => {
        const resource = id === 'custom' ? local : id === 'noto' ? noto : undefined
        const label = labels[profile][id]
        const missing = resource && !resource.url
        const font = readingFont(id, profile, document.baseURI, resource?.url)
        const busy = pending === id
        const action = busy ? '取消' : missing ? (id === 'custom' ? '导入' : '下载') : ''
        return (
          <div className="font-choice" key={id}>
            {font.fontCss && <style>{font.fontCss}</style>}
            <button
              type="button"
              className="font-choice-select"
              disabled={resource?.isLoading}
              aria-label={action + label}
              aria-pressed={face === id && !missing}
              onClick={busy ? stop : () => choose(id)}
            >
              <span>{label}</span>
              {busy ? (
                <>
                  <small role="status">{id === 'noto' ? '下载中' : '导入中'}</small>
                  <X size={18} />
                </>
              ) : missing ? (
                id === 'custom' ? (
                  <FileUp size={18} />
                ) : (
                  <>
                    <small>13.6 MB</small>
                    <Download size={18} />
                  </>
                )
              ) : (
                <>
                  {id !== 'original' && (
                    <span lang={profile} style={{ fontFamily: font.fontFamily }}>
                      {profile === 'ja' ? '雨の駅' : 'Afterdot'}
                    </span>
                  )}
                  {face === id && <Check size={18} />}
                </>
              )}
            </button>
            {id === 'custom' && !missing && !busy && (
              <button
                type="button"
                className="font-choice-replace"
                aria-label="替换本地字体"
                onClick={() => {
                  stop()
                  fileInput.current?.click()
                }}
              >
                <FileUp size={18} />
              </button>
            )}
          </div>
        )
      })}
      <input
        type="file"
        hidden
        ref={fileInput}
        aria-label="选择字体文件"
        accept=".ttf,.otf,.woff,.woff2,font/*,application/octet-stream"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void save('custom', file)
        }}
      />
      {error ? (
        <p role="alert">{error}</p>
      ) : local.isError || noto.isError ? (
        <p role="alert">无法读取离线字体，内置字体仍可使用。</p>
      ) : null}
    </div>
  )
}
