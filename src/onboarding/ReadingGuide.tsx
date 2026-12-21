import { driver } from 'driver.js'
import { useEffect, useEffectEvent, useRef } from 'react'
import { t } from '../language/pairs'
import type { Preferences } from '../library/data'
import { positionGuide } from './positionGuide'
import 'driver.js/dist/driver.css'
import './guide.css'

interface Props {
  chapter: Document
  flow: Preferences['flow']
  close: () => void
  showTools: (visible: boolean) => void
}
export function ReadingGuide({ chapter, flow, close, showTools }: Props) {
  const marker = useRef<HTMLDivElement>(null)
  const finish = useEffectEvent(close)
  useEffect(() => {
    const root = marker.current
    const view = root?.ownerDocument.defaultView
    if (!root || !view) return
    const touch = view.matchMedia('(pointer:coarse)').matches
    let active = true
    showTools(true)
    const tour = driver({
      animate: !view.matchMedia('(prefers-reduced-motion:reduce)').matches,
      duration: 180,
      stageRadius: 12,
      stagePadding: 5,
      popoverOffset: 14,
      scrollIntoView: false,
      showProgress: true,
      progressText: '{{current}} / {{total}}',
      nextBtnText: t('下一步', 'Next'),
      prevBtnText: t('上一步', 'Back'),
      doneBtnText: t('完成', 'Done'),
      closeBtnLabel: t('跳过引导', 'Skip guide'),
      overlayOpacity: 0.38,
      overlayClickBehavior: 'none',
      disableActiveInteraction: true,
      popoverClass: 'reading-guide',
      onPopoverPositioned: ({ wrapper }) => {
        if (view.innerWidth <= 600) {
          wrapper.style.left = '50%'
          wrapper.style.right = 'auto'
        }
      },
      onPopoverRender: ({ closeButton }) => {
        closeButton.textContent = t('跳过', 'Skip')
        closeButton.dataset.backLayer = ''
      },
      onDestroyed: () => {
        if (active) finish()
      },
      steps: [
        {
          element: '.guide-word',
          popover: {
            title: t('轻点查词', 'Tap a word'),
            description: t(
              '点一个词，查看本地释义。点加号，连同原句一起收藏。',
              'Tap a word to see its definition. Tap + to save it with the sentence.',
            ),
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-line',
          popover: {
            title: t('双击查看整句', 'Double-tap a sentence'),
            description: t(
              '双击正文或点句末标点，摘录整句。部分样章附有翻译和语法解析。',
              'Double-tap text or tap the final punctuation to save a sentence. Some samples include translations and grammar notes.',
            ),
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-phrase',
          popover: {
            title: touch
              ? t('长按选一段', 'Touch and hold to select')
              : t('拖动选择文字', 'Drag to select text'),
            description: touch
              ? t(
                  '长按后拖动两端，选好后点摘录。跨页时用选文条上的箭头继续。',
                  'Drag the handles to select text, then tap Excerpt. Use the arrows to continue across pages.',
                )
              : t(
                  '选好后点摘录。跨页时用选文条上的箭头继续。',
                  'Select text and click Excerpt. Use the arrows to continue across pages.',
                ),
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-turn',
          popover: {
            title:
              flow === 'scrolled'
                ? t('上下滚动', 'Scroll through chapters')
                : t('翻到下一页', 'Turn the page'),
            description:
              flow === 'scrolled'
                ? touch
                  ? t(
                      '滚到章末再上拉，看到提示后松手。回到上一章就反向操作。',
                      'At the end of a chapter, swipe up and release when prompted. Reverse the gesture to go back.',
                    )
                  : t(
                      '用滚轮读到章末，稍停后继续滚动即可跨章。',
                      'Pause at the end of a chapter, then scroll again to continue.',
                    )
                : touch
                  ? t('向左滑到下一页，向右滑回上一页。', 'Swipe left for the next page or right to go back.')
                  : t('用方向键或滚轮前后翻页。', 'Use the arrow keys or scroll wheel to turn pages.'),
            side: 'top',
            align: 'center',
          },
        },
        {
          element: '.tools-layer footer',
          popover: {
            title: t('轻点空白，呼出菜单', 'Tap a margin for the menu'),
            description: t(
              '从目录跳章，在「排版」调整字体和行距。「阅读方式」里可按需打开行间释义、专注排版或阅读辅助着色（默认关闭）。',
              'Jump to a chapter, adjust fonts and spacing, or turn on inline meanings, focus layout, or reading guides (off by default) in reading settings.',
            ),
            side: 'top',
            align: 'center',
          },
        },
      ],
    })
    const refresh = () => {
      positionGuide(root, chapter)
      if (tour.isActive()) tour.refresh()
    }
    const observer = new view.ResizeObserver(refresh)
    observer.observe(chapter.body)
    view.addEventListener('resize', refresh)
    const start = view.requestAnimationFrame(() => {
      refresh()
      tour.drive()
    })
    return () => {
      active = false
      view.cancelAnimationFrame(start)
      observer.disconnect()
      view.removeEventListener('resize', refresh)
      tour.destroy()
    }
  }, [chapter, flow, showTools])
  return (
    <div className="guide-position" ref={marker} aria-hidden="true">
      <div className="guide-word" />
      <div className="guide-line" />
      <div className="guide-phrase" />
      <div className="guide-turn" />
    </div>
  )
}
