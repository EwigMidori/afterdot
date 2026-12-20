import { createReadStream, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { strFromU8, unzipSync } from 'fflate'
import { adjConjugate, conjugate, conjugateAuxiliaries } from 'kamiya-codec'
import { Converter } from 'opencc-js/t2cn'
import { z } from 'zod'

const chinese=Converter({from:'tw',to:'cn'})
const levelData = z.record(z.string(),z.array(z.object({reading:z.string(),level:z.int().min(1).max(5)})))
const strings = z.array(z.string()).default([])
const entry = z.object({
  word:z.string(),pos:z.string(),categories:strings,redirects:strings,
  senses:z.array(z.object({glosses:strings,tags:strings})).default([]),
  forms:z.array(z.object({form:z.string(),tags:strings,ruby:z.array(z.tuple([z.string(),z.string()])).default([])})).default([]),
  sounds:z.array(z.object({other:z.string().optional()})).default([])
})

function glosses(row) {
  const original=row.senses.filter(s=>!s.tags.some(t=>['obsolete','archaic','no-gloss','form-of'].includes(t)))
    .flatMap(s=>s.glosses)
  const choices=original.flatMap(text=>{
    if(!text.includes('\n')) return [text]
    const lines=text.split('\n').map(s=>s.trim()).filter(Boolean)
    const numbered=lines.filter(s=>/^\d+\.\s*/.test(s))
    if(numbered.length) return numbered.map(s=>s.replace(/^\d+\.\s*/,''))
    return lines.filter(s=> !s.includes('【') && !/^(?:[自他动形名サ副连感数代助五一]+)$/.test(s)).slice(0,1)
  })
  return choices.filter(s=>/\p{Script=Han}/u.test(s) && !/^参见|^見 |^同「|^同上|^參見|^另見|^#/.test(s))
    .map(s=>chinese(s).replace(/[。；]$/,'').slice(0,112)).slice(0,5)
}

const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u
function pronunciation(row) {
  const canonical=row.forms.find(s=>s.form===row.word&&s.tags.includes('canonical')&&s.ruby.length)
  let sound=canonical?.form??''
  for (const [kanji,ruby] of canonical?.ruby??[]) sound=sound.replace(kanji,ruby)
  return [sound,...row.sounds.map(s=>s.other),row.senses[0]?.glosses[0]?.match(/【([^】]+)】/u)?.[1]]
    .find(s=>s && kana.test(s))??''
}

function inflections(row,word) {
  const raw=row.senses[0]?.glosses[0]??''
  if((row.pos==='adj'||/\n形\n/.test(raw))&&word.endsWith('い')) {
    return ['Past','Negative','NegativePast','ConjunctiveTe','Conditional'].flatMap(k=>adjConjugate(word,k,true))
  }
  if(row.pos!=='verb'&&!/\n[自他动]+[五一]\n/.test(raw))return []
  if(!/[うくぐすつぬぶむる]$/.test(word)||/くださる$|^です$/.test(word))return []
  const ichidan = row.categories.some(s=>s.includes('一段')) || /\n[自他动]+一\n/.test(raw)
  return [
    ...['Te','Ta','Tara','Tari'].flatMap(k=>conjugate(word,k,ichidan)),
    ...['Negative','Conditional','Conjunctive'].map(k=>conjugate(word,k,ichidan).at(-1)),
    ...[['Masu','Ta'],['Masu','Negative'],['Masu','Volitional'],['Nai','Ta'],['Tai','Dictionary'],
      ['TeIru','Dictionary'],['TeIru','Ta'],['ReruRareru','Dictionary'],['ReruRareru','Ta']]
      .flatMap(([aux,k])=>conjugateAuxiliaries(word,[aux],k,ichidan)),
    ...conjugateAuxiliaries(word,['TeIru','Masu'],'Dictionary',ichidan),
  ]
}

export async function japanese(source,levelsArchive) {
  const name='JLPT_Vocabulary-main/data/vocab/results/JLPT_vocab_ALL.json'
  const levels=levelData.parse(JSON.parse(strFromU8(unzipSync(readFileSync(levelsArchive),{filter:e=>e.name===name})[name])))
  const rows=new Map()
  const aliases=new Map()
  const redirects=new Map()
  const rubies=new Map()
  const lines=createInterface({input:createReadStream(source),crlfDelay:Infinity})
  for await(const line of lines) {
    if(!line.trim()) continue
    const row=entry.parse(JSON.parse(line))
    const word=row.word.normalize('NFKC')
    if(!/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]{1,24}$/u.test(word))continue
    if(row.pos==='soft-redirect' && row.redirects.length) redirects.set(word,row.redirects)
    if(['name','character','romanization','soft-redirect','symbol','syllable'].includes(row.pos))continue
    const senses=glosses(row)
    if(!senses.length)continue
    for(const form of row.forms) {
      if(form.form!==word || !form.tags.includes('canonical') || !form.ruby.length)continue
      const choices=rubies.get(word)??[]
      choices.push(form.ruby)
      rubies.set(word,choices)
    }
    const level=levels[word]?.toSorted((a,b)=>b.level-a.level)[0]
    const previous=rows.get(word)
    const reading=previous?.[0] || pronunciation(row) || level?.reading || (kana.test(word)?word:'')
    rows.set(word,[reading,[...new Set([...(previous?.[1]??[]),...senses])].slice(0,5),level?6-level.level:6])
    for(const form of inflections(row,word)) {
      if(form && form!==word && form.length>=2 && form.length<=18) aliases.set(form,word)
    }
  }
  for(const [word,targets] of redirects) {
    if(rows.has(word))continue
    const target=targets.find(value=>rows.has(value))
    if(!target)continue
    const [reading,senses,tier]=rows.get(target)
    const level=levels[word]?.[0]
    rows.set(word,[level?.reading??(kana.test(word)?word:reading),senses,level?6-level.level:tier])
  }
  const common=readFileSync(new URL('./common-ja.txt',import.meta.url),'utf8')
  for (const line of common.trim().split(/\r?\n/)){
    const [word,reading,senses,tag]=line.split(' ')
    const original=rows.get(word)
    const level=levels[word]?.toSorted((a,b)=>b.level-a.level)[0]
    rows.set(word,[reading,senses.split('；'),level?6-level.level:Math.min(3,original?.[2]??1)])
    aliases.delete(word)
    if(tag) {
      const row={categories:tag==='v1'?['一段']:[],pos:tag==='adj'?'adj':'verb',senses:[]}
      for(const form of inflections(row,word))if(form!==word && form.length>=2)aliases.set(form,word)
    }
  }
  for(const [form,lemma] of aliases) if(rows.has(form)&&rows.get(form)[2]<=5&&rows.get(lemma)[2]>rows.get(form)[2])aliases.delete(form)
  return {rows,aliases,rubies}
}
