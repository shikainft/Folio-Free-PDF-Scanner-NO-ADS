import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as file, existsSync, readdirSync} from 'node:fs'
import {Script} from 'node:vm'
import {chunkSize, safeName,writeCache} from '../native/exports.mjs'

test('exports are single filename components with a preserved extension',()=>{
 assert.equal(safeName('../../form.pdf'),'-..-form.pdf')
 assert.equal(safeName('...'), 'Folio.pdf')
 assert.equal(safeName('Crédito: março.docx'),'Crédito- março.docx')
 assert.match(safeName('α'.repeat(250)+'.xlsx'),/^α{60}\.xlsx$/)
})
test('multiple base64 bridge calls preserve a binary document exactly',async()=>{
 const source=Buffer.alloc(chunkSize*2+37)
 for(let i=0;i<source.length;i++)source[i]=i%251
 const pieces=[]
 const capture=async (o)=>{
  assert.equal(o.path,'runs/result.pdf')
  assert.equal(o.directory,'CACHE')
  pieces.push(Buffer.from(o.data,'base64'))
  return {uri:'file:///runs/result.pdf'}
 }
 const uri=await writeCache({writeFile:capture,appendFile:capture},'CACHE','runs/result.pdf',new Blob([source]),async b=>Buffer.from(await b.arrayBuffer()).toString('base64'))
 assert.equal(uri,'file:///runs/result.pdf')
 assert.equal(pieces.length,3)
 assert.deepEqual(Buffer.concat(pieces),source)
})
test('a failed chunk aborts the export', async()=>{
 const fs={writeFile:async()=>({uri:'file:///x'}),appendFile:async()=>{throw Error('Storage full')}}
 await assert.rejects(writeCache(fs,'CACHE','x',new Blob([Buffer.alloc(chunkSize+1)]),async()=>''),/Storage full/)
})
test('the mobile package loads its scripts, styles, PDF engine and OCR locally',()=>{
 const html=file('www/index.html','utf8')
 for(const [,asset] of html.matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(existsSync('www/'+asset),asset)
 assert.match(html,/device.js[\s\S]+app.js[\s\S]+mobile.js/)
 assert.ok(!JSON.parse(file('capacitor.config.json')).server)
 for(const name of ['pdf.min.js','pdf.worker.min.js','eng.traineddata.gz','por.traineddata.gz','tesseract-core-lstm.wasm','worker.min.js'])assert.ok(existsSync('www/lib/'+name),name)
 assert.ok(!file('www/imaging.js','utf8').includes('.mjs'))
 for(const name of readdirSync('www').filter(n=>n.endsWith('.js')))new Script(file('www/'+name,'utf8'),{filename:name})
})
test('both apps have camera declarations and an export path',()=>{
 const manifest=file('android/app/src/main/AndroidManifest.xml','utf8')
 assert.match(manifest,/android.permission.CAMERA/)
 assert.match(manifest,/android:allowBackup="false"/)
 assert.match(file('android/app/src/main/res/xml/file_paths.xml','utf8'),/cache-path/)
 assert.match(file('ios/App/App/Info.plist','utf8'),/NSCameraUsageDescription/)
 assert.match(file('ios/App/App.xcodeproj/project.pbxproj','utf8'),/PrivacyInfo.xcprivacy in Resources/)
})
