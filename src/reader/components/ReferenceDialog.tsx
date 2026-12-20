import { useEffect, useState } from 'react'
import { Dialog } from '../../components/ui/Dialog'
import type { BookReference } from '../../engine/references'
import { t } from '../../language/pairs'

type Preview = { kind: 'text'; text: string } | { kind: 'image'; src: string }

export function ReferenceDialog({ reference, close }: { reference: BookReference; close: () => void }) {
  const [preview, setPreview] = useState<Preview>({ kind: 'text', text: t('正在读取…', 'Loading…') })
  const { kind, label } = reference
  const title =
    kind === 'plate'
      ? t('插图', 'Illustration')
      : label && label.length < 12
        ? `${t('脚注', 'Footnote')} ${label}`
        : t('脚注', 'Footnote')
  useEffect(() => {
    let active = true
    let url: string | undefined
    void reference
      .read()
      .then((content) => {
        if (!active) return
        if (typeof content === 'string') setPreview({ kind: 'text', text: content })
        else {
          url = URL.createObjectURL(content)
          setPreview({ kind: 'image', src: url })
        }
      })
      .catch(() => {
        if (active)
          setPreview({
            kind: 'text',
            text: t(
              '无法读取这条引用，请检查原书中的链接或文件。',
              'Couldn’t open this reference. Check the link or file in the book.',
            ),
          })
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [reference])
  return (
    <Dialog title={title} close={close}>
      <div
        className="max-h-[55dvh] overflow-auto overscroll-contain whitespace-pre-line [overflow-wrap:anywhere] font-(family-name:--serif) text-[17px] leading-relaxed"
        aria-live="polite"
      >
        {preview.kind === 'text' ? (
          preview.text
        ) : (
          <figure>
            <img
              className="mx-auto max-w-full"
              src={preview.src}
              alt={label || t('插图', 'Illustration')}
              onError={() =>
                setPreview({
                  kind: 'text',
                  text: t('这张插图无法显示。', 'Couldn’t display this illustration.'),
                })
              }
            />
            {label && <figcaption className="mt-3 text-[15px]">{label}</figcaption>}
          </figure>
        )}
      </div>
    </Dialog>
  )
}
