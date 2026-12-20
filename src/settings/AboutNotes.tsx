import { t } from '../language/pairs'

export function AboutNotes({ page }: { page: 'help' | 'privacy' }) {
  if (page === 'privacy')
    return (
      <div className="about-note">
        <h3>{t('保存在本机', 'On this device')}</h3>
        <p>
          {t(
            '书籍、书签、熟词和复习记录保存在本机。查词时，应用读取随附词典。',
            'Afterdot stores books, bookmarks, known words and review history on this device. Lookups use the bundled dictionaries.',
          )}
        </p>
        <h3>{t('备份文件', 'Backup files')}</h3>
        <p>
          {t(
            '导出的 ZIP 包含两种学习语言的书籍、设置和学习记录。拿到文件的人可以读取其中的内容，请保存在私密位置。',
            'The ZIP contains books, settings and study records for both learning languages. Anyone with the file can read it. Keep it in a private location.',
          )}
        </p>
        <h3>{t('无线传书', 'Wi-Fi transfer')}</h3>
        <p>
          {t(
            '开启传书后，使用同一局域网内的设备访问屏幕上的地址并输入配对码。请在可信网络使用，完成后关闭传书窗口。',
            'When transfer is open, another device on your local network can use the address and pairing code on screen. Use a trusted network and close the transfer window when finished.',
          )}
        </p>
        <h3>{t('可选字体', 'Optional fonts')}</h3>
        <p>
          {t(
            '选择下载 Noto Serif JP 时，应用会连接 GitHub 获取字体文件。',
            'Choosing to download Noto Serif JP connects to GitHub to retrieve the font file.',
          )}
        </p>
      </div>
    )
  return (
    <div className="about-note">
      <h3>{t('开始阅读', 'Start reading')}</h3>
      <p>
        {t(
          '在书架点一本书，或点「导入」添加自己的书。点正文空白处可以打开目录、添加书签或调整字号。',
          'Open a book on your shelf or select Import to add your own. Tap a blank area to open the contents, add a bookmark or adjust text size.',
        )}
      </p>
      <h3>{t('查词和读句子', 'Look up words and sentences')}</h3>
      <p>
        {t(
          '轻点单词查看释义。双击正文或点句末标点可查看整句。部分样章还附有译文和语法讲解。',
          'Tap a word to look it up. Double-tap text or tap the final punctuation to see the whole sentence. Selected samples include translations and grammar notes.',
        )}
      </p>
      <h3>{t('收藏与复习', 'Save and review')}</h3>
      <p>
        {t(
          '点释义旁的加号，连同原句一起收藏。在「复习」中回忆词义，再查看答案并评分。',
          'Tap the plus sign to save a word with its sentence. In Review, recall the meaning before revealing the answer and rating your recall.',
        )}
      </p>
      <h3>{t('切换学习语言', 'Switch languages')}</h3>
      <p>
        {t(
          '在「设置」的「语言」里选择界面和解释语言，再选择学习语言。学习同一语言时，书架和进度共用。切回原来的解释语言就能查看原有词库。',
          'Choose Languages in Settings. Books and reading progress stay with the language you study. Switch back to an earlier explanation language to see its vocabulary.',
        )}
      </p>
    </div>
  )
}
