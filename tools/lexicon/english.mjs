import { createReadStream } from 'node:fs'
import { parse } from 'csv-parse'
import { z } from 'zod'

const entry = z.object({
  word: z.string(), phonetic: z.string(), translation: z.string(),
  exchange: z.string(), tag: z.string(), bnc: z.coerce.number(), frq: z.coerce.number(),
})

function level(row) {
  const tags = row.tag.split(' ')
  const tier = ['zk', 'gk', 'cet4', 'cet6', 'ielts', 'toefl', 'ky', 'gre'].findIndex(tag=>tags.includes(tag))
  if (tier !== -1) return Math.min(5,tier+1)
  const rank = Math.min(row.bnc || Infinity, row.frq || Infinity)
  return [1500,3400,5000,7400,15000,Infinity].findIndex(limit=>rank<=limit)+1
}

function meanings(text) {
  const senses = text.split(/\\n|\n/).map(s=>s.trim())
    .filter(s=>s && !/的(过去|第三人称|现在分词|复数|比较级|最高级)|^\[网络\]|^网络\s|^见\s/.test(s))
  const common = senses.filter(s=>!s.startsWith('['))
  return (common.length ? common : senses).filter(s=>/[\p{Script=Han}]/u.test(s))
    .map(s=>s.replace(/\s*[;,]\s*/g,'，').replace(/[.。]$/,'').slice(0,120)).slice(0,5)
}

const valid = /^[a-z]+(?:[' -][a-z]+){0,4}$/

export async function english(path) {
  const rows = new Map()
  const aliases = new Map()
  const records = createReadStream(path).pipe(parse({columns:true, bom:true}))
  for await (const data of records) {
    const row = entry.parse(data)
    const term = row.word.trim().toLowerCase()
    if(!valid.test(term) || term.length>46 || !row.translation) continue
    const exchange = row.exchange.split('/').map(s=>s.split(':'))
    const base = exchange.find(([k])=>k==='0')?.[1]?.toLowerCase()
    if (base && base!==term && valid.test(base)) aliases.set(term,base)
    const tier = level(row)
    const senses = meanings(row.translation)
    if(!senses.length) continue
    if (tier===6 && !row.phonetic && !row.frq && !row.bnc && !term.includes(' ')) continue
    if (term.includes(' ') && !row.tag && !row.frq && !row.bnc &&
        (senses.every(s=>s.startsWith('[')) || row.word!==term || term.length>27)) continue
    const previous = rows.get(term)
    if(previous && (term!==row.word || previous[2]<tier)) continue
    rows.set(term,[row.phonetic.replaceAll("'",'ˈ').replaceAll(':','ː').replaceAll('ә','ə'),senses,tier])
    if(tier===6 && !row.frq && !row.bnc) continue
    for (const [key,form] of exchange) {
      if (!['d','i','p','s','3','r','t'].includes(key) || !form || !valid.test(form) || term===form) continue
      if(!aliases.has(form)) aliases.set(form,term)
    }
  }
  // Preserve independently frequent headwords such as "thought" alongside verbal senses.
  for (const [form,base] of aliases) {
    const original = rows.get(form)
    if(!rows.has(base) || (original && original[2]<=4 && rows.get(base)[2] > original[2])) {
      aliases.delete(form)
    }
  }
  return {rows,aliases}
}
