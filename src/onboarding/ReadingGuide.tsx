import { driver } from 'driver.js'
import { useEffect, useEffectEvent, useRef } from 'react'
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
      nextBtnText: '下一步',
      prevBtnText: '上一步',
      doneBtnText: '完成',
      closeBtnLabel: '跳过引导',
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
        closeButton.textContent = '跳过'
        closeButton.dataset.backLayer = ''
      },
      onDestroyed: () => {
        if (active) finish()
      },
      steps: [
        {
          element: '.guide-word',
          popover: {
            title: '轻点查词',
            description: '点一个词，查看本地释义。点加号，连同原句一起收藏。',
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-line',
          popover: {
            title: '双击查看整句',
            description: '双击正文或点句末标点，摘录整句。部分样章附有翻译和语法解析。',
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-phrase',
          popover: {
            title: touch ? '长按选一段' : '拖动选择文字',
            description: touch
              ? '长按后拖动两端，选好后点摘录。跨页时用选文条上的箭头继续。'
              : '选好后点摘录。跨页时用选文条上的箭头继续。',
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '.guide-turn',
          popover: {
            title: flow === 'scrolled' ? '上下滚动' : '翻到下一页',
            description:
              flow === 'scrolled'
                ? touch
                  ? '滚到章末再上拉，看到提示后松手。回到上一章就反向操作。'
                  : '用滚轮读到章末，稍停后继续滚动即可跨章。'
                : touch
                  ? '向左滑到下一页，向右滑回上一页。'
                  : '用方向键或滚轮前后翻页。',
            side: 'top',
            align: 'center',
          },
        },
        {
          element: '.tools-layer footer',
          popover: {
            title: '轻点空白，呼出菜单',
            description: '从目录跳章，在「排版」调整字体和行距。「阅读方式」里还能开启行间释义。',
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
