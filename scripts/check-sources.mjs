// Lists numbers in each entry that its own sources never mention, so a human can review them.
import fs from 'node:fs'
const dir = new URL('../src/content/', import.meta.url)
const strip = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#160;|&nbsp;/g, ' ').replace(/(\d),(\d{3})/g, '$1$2').replace(/\s+/g, ' ')
const get = async u => { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'source-checker/1.0' } }); return { s: r.status, t: r.ok ? await r.text() : '' } } catch (e) { return { s: 'ERR', t: '' } } }
async function text(u) {
  const doi = u.match(/doi\.org\/(.+)/)?.[1]
  if (!doi) { const r = await get(u); return { s: r.s, t: strip(r.t), n: '' } }
  const [c, e] = await Promise.all([get('https://api.crossref.org/works/' + encodeURIComponent(doi)), get(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&query=DOI:"${doi}"`)])
  let n = '', t = ''
  try { const m = JSON.parse(c.t).message; n = `${m.author?.[0]?.family} ${m.issued['date-parts'][0][0]} ${m.title[0]}`; t += ' ' + (m.abstract ?? '') } catch {}
  try { t += ' ' + (JSON.parse(e.t).resultList.result[0]?.abstractText ?? '') } catch {}
  return { s: c.s, t: strip(n + t), n }
}
const jobs = []
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) for (const e of JSON.parse(fs.readFileSync(new URL(f, dir)))) jobs.push(e)
let i = 0; const out = []
await Promise.all(Array.from({ length: 14 }, async () => { while (i < jobs.length) { const k = i++, e = jobs[k]
  const rs = await Promise.all(e.src.map(s => text(s[1]))); const all = rs.map(r => r.t).join(' ')
  const nums = [...new Set(`${e.date} ${e.short} ${e.long}`.replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(\.\d+)?/g) ?? [])]
  out[k] = `${e.id} [${rs.map(r => r.s + ':' + r.t.length + (r.n ? ' ' + r.n : '')).join(' | ')}]\n     missing: ${nums.filter(n => !all.includes(n)).join(' ') || '-'}` } }))
console.log(out.join('\n'))
