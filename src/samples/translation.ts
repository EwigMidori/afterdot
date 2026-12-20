// 前两项用于原句、译文逐字定位。词条与语境片段不同时才补充原形和释义。
export type SamplePair = [source: string, target: string, lemma?: string, gloss?: string, reading?: string]

export interface SampleTranslation {
  en: string
  zh: string
  pairs: SamplePair[]
}
