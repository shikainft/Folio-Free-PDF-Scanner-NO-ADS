const path=require('node:path')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs')
;(async()=>{
 const root=path.dirname(path.resolve(process.env.FOLIO_WWW||path.join(__dirname,'../../www')))
 const {writeCache,chunkSize}=await import(pathToFileURL(path.join(root,'native','exports.mjs')))
 const buf=Buffer.alloc(64*1024*1024+57)
 for(let i=0;i<buf.length;i++)buf[i]=(i*19+Math.floor(i/chunkSize))%251
 const blob=new Blob([buf]),encode=async b=>Buffer.from(await b.arrayBuffer()).toString('base64')
 for(const failAt of [0,65]){
  let count=0,offset=0,valid=true,caught=false
  const send=async({data})=>{
   count++
   if(count===failAt)throw new Error('test interruption')
   const piece=Buffer.from(data,'base64')
   if(!piece.equals(buf.subarray(offset,offset+piece.length))||piece.length>chunkSize)valid=false
   offset+=piece.length
   return {uri:'local'}
  }
  const start=performance.now()
  try{await writeCache({writeFile:send,appendFile:send},'CACHE','test.pdf',blob,encode)}
  catch(e){if(e.message!=='test interruption')throw e;caught=true}
  const elapsed=Math.round(performance.now()-start)
  const ok=valid&&(failAt?caught&&count===failAt:!caught&&offset===buf.length)
  const entry=JSON.stringify({group:'bridge',name:failAt?'Midstream interruption':'64 MiB + 57 bytes',elapsed,count,offset,ok})
  fs.mkdirSync('results',{recursive:true})
  fs.appendFileSync('results/bridge.jsonl',entry+'\n');console.log(entry)
  if(!ok)process.exitCode=1
 }
})()
