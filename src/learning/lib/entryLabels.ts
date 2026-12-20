import { t } from '../../language/pairs'
import { isSentence, type Word } from '../schema'

export function entryLabels(word: Word) {
  return isSentence(word)
    ? {
        field: t('译文', 'Translation'),
        placeholder: t('填写整句译文', 'Enter a translation of the sentence'),
        save: t('保存译文', 'Save translation'),
        reveal: t('显示译文', 'Show translation'),
        master: t('标为已掌握', 'Mark as mastered'),
        undo: t('取消掌握', 'Undo mastery'),
        mastered: t('已掌握', 'Mastered'),
        remove: t('删除句子', 'Delete sentence'),
        confirm: t('删除句子、译文和复习记录？', 'Delete this sentence, its translation and review history?'),
        complete: t('AI 翻译', 'Translate with AI'),
      }
    : {
        field: t('释义', 'Definition'),
        placeholder: t('填写语境释义', 'Enter a definition in context'),
        save: t('保存释义', 'Save definition'),
        reveal: t('显示释义', 'Show definition'),
        master: t('标为熟词', 'Mark as known'),
        undo: t('取消熟词', 'Mark as unknown'),
        mastered: t('转为熟词', 'Mark known'),
        remove: t('删除词条', 'Delete word'),
        confirm: t('删除词条、原句和复习记录？', 'Delete this word, its examples and review history?'),
        complete: t('AI 补全', 'Fill with AI'),
      }
}
