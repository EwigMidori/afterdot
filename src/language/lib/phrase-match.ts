const possessiveWords = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their'])

const irregularEnglish: Readonly<Record<string, string>> = {
  am: 'be',
  is: 'be',
  are: 'be',
  was: 'be',
  were: 'be',
  been: 'be',
  being: 'be',
  has: 'have',
  had: 'have',
  having: 'have',
  does: 'do',
  did: 'do',
  done: 'do',
  doing: 'do',
  made: 'make',
  took: 'take',
  taken: 'take',
  came: 'come',
  became: 'become',
  lost: 'lose',
  caught: 'catch',
  paid: 'pay',
  kept: 'keep',
  brought: 'bring',
  bought: 'buy',
  thought: 'think',
  taught: 'teach',
  fought: 'fight',
  sought: 'seek',
  found: 'find',
  told: 'tell',
  sold: 'sell',
  held: 'hold',
  stood: 'stand',
  understood: 'understand',
  broke: 'break',
  broken: 'break',
  chose: 'choose',
  chosen: 'choose',
  drove: 'drive',
  driven: 'drive',
  ate: 'eat',
  eaten: 'eat',
  fell: 'fall',
  fallen: 'fall',
  felt: 'feel',
  forgot: 'forget',
  forgotten: 'forget',
  got: 'get',
  gotten: 'get',
  gave: 'give',
  given: 'give',
  went: 'go',
  gone: 'go',
  grew: 'grow',
  grown: 'grow',
  heard: 'hear',
  knew: 'know',
  known: 'know',
  left: 'leave',
  meant: 'mean',
  met: 'meet',
  ran: 'run',
  saw: 'see',
  seen: 'see',
  said: 'say',
  sent: 'send',
  showed: 'show',
  shown: 'show',
  slept: 'sleep',
  spoke: 'speak',
  spoken: 'speak',
  spent: 'spend',
  swam: 'swim',
  swum: 'swim',
  threw: 'throw',
  thrown: 'throw',
  wrote: 'write',
  written: 'write',
  wore: 'wear',
  worn: 'wear',
  won: 'win',
  laid: 'lay',
  led: 'lead',
  rose: 'rise',
  risen: 'rise',
  sang: 'sing',
  sung: 'sing',
  sank: 'sink',
  sunk: 'sink',
  shook: 'shake',
  shaken: 'shake',
  stole: 'steal',
  stolen: 'steal',
  struck: 'strike',
  stuck: 'stick',
  swept: 'sweep',
  swung: 'swing',
  tore: 'tear',
  torn: 'tear',
  woke: 'wake',
  woken: 'wake',
  bore: 'bear',
  borne: 'bear',
  beat: 'beat',
  beaten: 'beat',
  began: 'begin',
  begun: 'begin',
  bent: 'bend',
  bit: 'bite',
  bitten: 'bite',
  blew: 'blow',
  blown: 'blow',
  built: 'build',
  burnt: 'burn',
  burst: 'burst',
  cast: 'cast',
  crept: 'creep',
  dealt: 'deal',
  dug: 'dig',
  drew: 'draw',
  drawn: 'draw',
  drank: 'drink',
  drunk: 'drink',
  fed: 'feed',
  fled: 'flee',
  flew: 'fly',
  flown: 'fly',
  froze: 'freeze',
  frozen: 'freeze',
  hung: 'hang',
  hid: 'hide',
  hidden: 'hide',
  hurt: 'hurt',
  knelt: 'kneel',
  lent: 'lend',
  lit: 'light',
  rode: 'ride',
  ridden: 'ride',
  rang: 'ring',
  rung: 'ring',
  shone: 'shine',
  shot: 'shoot',
  shrank: 'shrink',
  shrunk: 'shrink',
  slid: 'slide',
  spun: 'spin',
  sprang: 'spring',
  sprung: 'spring',
  stung: 'sting',
  swore: 'swear',
  sworn: 'swear',
  wept: 'weep',
  wound: 'wind',
}

function doubledStem(stem: string) {
  if (stem.length < 3) return undefined
  const last = stem.at(-1)
  if (!last || last !== stem.at(-2) || /[aeiou]/.test(last)) return undefined
  return stem.slice(0, -1)
}

// Used by surfaces that have no loaded level index, such as the phrase chip
// in the reader definition card. The level index supplies exact lemmas when
// available; this covers regular endings and common irregulars.
export function englishLemmaCandidates(word: string): string[] {
  const wordForm = word.toLowerCase()
  const out: string[] = []
  const add = (value: string | undefined) => {
    if (value && value !== wordForm && !out.includes(value)) out.push(value)
  }
  const irregular = irregularEnglish[wordForm]
  if (irregular) add(irregular)
  if (wordForm.endsWith('ies') && wordForm.length > 3) add(`${wordForm.slice(0, -3)}y`)
  if (wordForm.endsWith('ied') && wordForm.length > 3) add(`${wordForm.slice(0, -3)}y`)
  if (wordForm.endsWith('ing') && wordForm.length > 4) {
    const stem = wordForm.slice(0, -3)
    add(doubledStem(stem))
    add(stem)
    add(`${stem}e`)
    if (stem.endsWith('y')) add(`${stem.slice(0, -1)}ie`)
  }
  if (wordForm.endsWith('ed') && wordForm.length > 3) {
    const stem = wordForm.slice(0, -2)
    add(doubledStem(stem))
    add(stem)
    add(`${stem}e`)
    if (stem.endsWith('i')) add(`${stem.slice(0, -1)}y`)
  }
  if (wordForm.endsWith('es') && wordForm.length > 3) {
    add(wordForm.slice(0, -2))
    add(wordForm.slice(0, -1))
  } else if (wordForm.endsWith('s') && wordForm.length > 2 && !wordForm.endsWith('ss')) {
    add(wordForm.slice(0, -1))
  }
  return out
}

function singularEnglish(word: string) {
  if (word.endsWith('ies') && word.length > 3) return `${word.slice(0, -3)}y`
  if (word.endsWith('es') && word.length > 3 && /(?:s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s') && word.length > 2 && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

// Convert possessive pronoun slots and tolerate plural nouns right after
// "one's" (make up their minds -> make up one's mind).
export function englishPossessiveKeys(tokens: readonly string[]): string[] {
  const replaced = tokens.map((token) => (possessiveWords.has(token) ? "one's" : token))
  if (replaced.every((token, index) => token === tokens[index])) return []
  const keys = [replaced.join(' ')]
  const singular = replaced.map((token, index) => {
    if (index === 0 || replaced[index - 1] !== "one's") return token
    return singularEnglish(token)
  })
  const singularKey = singular.join(' ')
  if (singularKey !== keys[0]) keys.push(singularKey)
  return keys
}

const fillerPronouns = new Set([
  'it',
  'him',
  'her',
  'them',
  'me',
  'us',
  'you',
  'this',
  'that',
  'these',
  'those',
  'everything',
  'something',
  'anything',
  'nothing',
  'everyone',
  'someone',
  'anyone',
  'everybody',
  'somebody',
  'anybody',
  'nobody',
  'oneself',
  'myself',
  'yourself',
  'himself',
  'herself',
  'itself',
  'ourselves',
  'themselves',
  'all',
])

const fillerDeterminers = new Set([
  'the',
  'a',
  'an',
  'this',
  'that',
  'these',
  'those',
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
  'some',
  'any',
  'each',
  'every',
  'another',
  'no',
])

const fillerStopWords = new Set([
  'a',
  'an',
  'the',
  'this',
  'that',
  'these',
  'those',
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
  'me',
  'you',
  'him',
  'us',
  'them',
  'it',
  'to',
  'in',
  'on',
  'at',
  'by',
  'for',
  'of',
  'with',
  'from',
  'into',
  'onto',
  'upon',
  'and',
  'or',
  'but',
  'nor',
  'so',
  'yet',
  'if',
  'as',
  'than',
  'then',
  'is',
  'am',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'shall',
  'should',
  'can',
  'could',
  'may',
  'might',
  'must',
  'not',
  'never',
  'very',
  'too',
  'also',
  'just',
  'only',
  'up',
  'down',
  'off',
  'out',
  'away',
  'back',
  'over',
  'about',
  'after',
  'before',
])

// A separable phrasal verb may only take a short object pronoun
// ("look it up") or a determiner + noun phrase ("turn the light off").
export function isSeparableFiller(tokens: readonly string[]): boolean {
  if (tokens.length === 0 || tokens.length > 3) return false
  if (tokens.length === 1) return fillerPronouns.has(tokens[0])
  if (!fillerDeterminers.has(tokens[0])) return false
  return tokens.slice(1).every((token) => !fillerStopWords.has(token))
}
