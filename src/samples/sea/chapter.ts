type Passage = [english: string, japanese: string, chinese: string]
type Match = [...text: Passage, englishLemma?: string, japaneseLemma?: string, gloss?: string]
type Sentence = [...text: Passage, ...matches: Match[]]
export interface Chapter {
  heading: Sentence
  paragraphs: Sentence[][]
}
