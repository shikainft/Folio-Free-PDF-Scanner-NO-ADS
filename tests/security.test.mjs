import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import {safeName} from '../native/exports.mjs'

const read=path=>readFileSync(path,'utf8')
const fflate=createRequire(import.meta.url)('../dist/lib/fflate.js')
const {readOfficeParts,readWorkbookParts}=runInNewContext(
 read('dist/office.js')+'\n;({readOfficeParts, readWorkbookParts})',{Uint8Array,fflate})
const archive=parts=>new Blob([fflate.zipSync(parts)])
const bytes=text=>fflate.strToU8(text)
const sheet='xl/worksheets/sheet1.xml'

test('Office imports bound entry count, individual size and total expanded bytes',async()=>{
 const two=archive({'a.xml':bytes('first'),'b.xml':bytes('second')})
 const allowed=/\.xml$/
 const parts=await readOfficeParts(two,allowed,6,11,2)
 assert.equal(fflate.strFromU8(parts['b.xml']),'second')
 for(const limits of [[5,11,2],[6,10,2],[6,11,1]]){
  await assert.rejects(readOfficeParts(two,allowed,...limits),/too large/)
 }
})
test('Office stream enforces limits even when sizes arrive at the end',async()=>{
 const chunks=[]
 const zip=new fflate.Zip((error,data)=>{if(error)throw error;chunks.push(data)})
 const entry=new fflate.ZipDeflate('notes.xml')
 zip.add(entry)
 entry.push(bytes('Folio test'),true)
 zip.end()
 const stream=new Blob(chunks)
 const parts=await readOfficeParts(stream,/notes\.xml$/,10,10)
 assert.equal(fflate.strFromU8(parts['notes.xml']),'Folio test')
 await assert.rejects(readOfficeParts(stream,/notes\.xml$/,9,10),/too large/)
})
test('only approved worksheet data reaches the spreadsheet reader',async()=>{
 const workbook=archive({'xl/workbook.xml':bytes('<workbook/>'),[sheet]:bytes('<worksheet/>'),'xl/media/photo.jpg':bytes('unused'),'notes.txt':bytes('unused')})
 const filtered=fflate.unzipSync(await readWorkbookParts(workbook))
 assert.deepEqual(Object.keys(filtered).sort(),['xl/workbook.xml',sheet])
 assert.equal(fflate.strFromU8(filtered[sheet]),'<worksheet/>')
 await assert.rejects(readWorkbookParts(archive({'xl/workbook.xml':bytes('<!DOCTYPE workbook><workbook/>')})),/Unsupported Excel XML/)
})
test('web bundle restricts scripts, frames, forms and outbound connections',()=>{
 const html=read('www/index.html')
 const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1]
 assert.ok(html.indexOf(policy)<html.indexOf('<script'))
 const flags=Object.fromEntries(policy.split(';').map(s=>{const [key,...values]=s.trim().split(/\s+/);return [key,values]}))
 for(const key of ['default-src','object-src','frame-src','base-uri','form-action'])assert.deepEqual(flags[key],["'none'"])
 assert.deepEqual(flags['script-src'],["'self'","'wasm-unsafe-eval'"])
 assert.deepEqual(flags['connect-src'],["'self'",'blob:','data:'])
})
test('Android only grants sharing paths for exports and camera files',()=>{
 const xml=read('android/app/src/main/res/xml/file_paths.xml')
 assert.deepEqual([...xml.matchAll(/<([\w-]+-path) [^>]*path="([^"]+)"/g)].map(m=>m.slice(1)),
  [['cache-path','folio-exports/'],['external-files-path','Pictures/']])
 assert.match(read('native/device.mjs'),/const root='folio-exports'/)
 const manifest=read('android/app/src/main/AndroidManifest.xml')
 assert.match(manifest,/android:usesCleartextTraffic="false"/)
 assert.match(manifest,/<provider\s[^>]*android:exported="false"/)
 assert.equal(JSON.parse(read('capacitor.config.json')).loggingBehavior,'none')
})
test('native filenames strip direction and control characters without losing the extension',()=>{
 assert.equal(safeName('May\u202einvoice\u2066.pdf'),'May-invoice-.pdf')
 assert.equal(safeName('Recibo 11,50 €.xlsx'),'Recibo 11,50 €.xlsx')
})
test('CSV export preserves numbers and quotes spreadsheet formula text',async()=>{
 const {delimitedBlob}=runInNewContext(read('dist/tables.js')+'\n;({delimitedBlob})',{Blob})
 assert.equal(await delimitedBlob([['=SUM(A1:A2)','-12','A, B']],'csv').text(),'"\'=SUM(A1:A2)","-12","A, B"')
})
test('redactions paint last with opaque coverage and a margin',()=>{
 const {flattenMarks}=runInNewContext(read('dist/paperwork.js')+'\n;({flattenMarks})')
 const draws=[]
 const ctx={save(){},restore(){},fillRect(...box){draws.push([this.fillStyle,...box])}}
 const region={x:10,y:15,w:40,h:8}
 flattenMarks({getContext:()=>ctx},[{...region,kind:'cover'},{...region,kind:'highlight'}])
 assert.deepEqual(draws.at(-1),['#000',9,14,43,11])
})
