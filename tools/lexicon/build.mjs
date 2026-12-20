import { mkdirSync, writeFileSync,copyFileSync,readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { strFromU8, unzipSync } from 'fflate'
import { english } from './english.mjs'
import { japanese } from './japanese.mjs'
import { levelColumns } from './levels.mjs'
import { readingColumns } from './readings.mjs'

const source='artifacts/.work/data'
function write(language, {rows,aliases,rubies}) {
  const folder='public/dicts/'+language
  mkdirSync(folder,{recursive:true})
  const sorted=[...new Set([...rows.keys(),...aliases.keys()])].sort()
  const hints=[], boundaries=[]
  const save=(name,body)=>writeFileSync(folder+'/'+name+'.dat',gzipSync(JSON.stringify(body),{level:9}))
  const width=Math.ceil(sorted.length/64)
  for(let i=0;i<sorted.length;i+=width){
    const partition=sorted.slice(i,i+width)
    const result=partition.map(term=>{
      const lemma=aliases.get(term)??term
      const [pronunciation,definitions,level]=rows.get(lemma)
      const inflected = term!==lemma && !rows.has(term)
      const primary = inflected ? definitions.toSorted((a,b)=>Number(/^v/.test(b))-Number(/^v/.test(a))) : definitions
      const extra=term!==lemma && (rows.get(term)?.[2]??6)<=4? rows.get(term)[1]:[]
      if(level<=5 || term!==lemma) hints.push([term,level,term!==lemma?lemma:''])
      return [term,[term===lemma?'':lemma,pronunciation,[...new Set([...extra,...primary])].slice(0,6),level]]
    })
    save(boundaries.length,Object.fromEntries(result))
    boundaries.push(partition.at(-1))
  }
  save('bounds',boundaries)
  save('levels',levelColumns(hints))
  if(language==='ja')save('readings',readingColumns(sorted,rows,aliases,rubies))
  console.info(language,{headwords:rows.size, aliases:aliases.size, search:sorted.length, hints:hints.length})
}

if(process.argv[2]!=='ja'){
  write('en',await english(source+'/ecdict.csv'))
  copyFileSync(source+'/ecdict-license.txt','public/dicts/en/LICENSE.txt')
}
if(process.argv[2]!=='en'){
  write('ja',await japanese(source+'/ja-sample.jsonl',source+'/jlpt.zip'))
  const license='JLPT_Vocabulary-main/LICENSE'
  const files=unzipSync(readFileSync(source+'/jlpt.zip'),{filter:e=>e.name===license})
  writeFileSync('public/dicts/ja/LICENSE.txt',[
    'Japanese-Chinese word definitions and forms adapted from Chinese Wiktionary contributors via Kaikki.org and Wiktextract.',
    'https://zh.wiktionary.org/  https://kaikki.org/zhwiktionary/',
    'Modified: selected Japanese entries, converted Chinese glosses to simplified Chinese, shortened glosses, added inflections and difficulty levels.',
    'This adapted Japanese-language dataset is distributed under CC BY-SA 4.0. https://creativecommons.org/licenses/by-sa/4.0/',
    'JLPT levels derived from Jonathan Waller, https://www.tanos.co.uk/jlpt/, Creative Commons Attribution, and Bluskyo/JLPT_Vocabulary.',
    '',strFromU8(files[license])
  ].join('\n'))
}
