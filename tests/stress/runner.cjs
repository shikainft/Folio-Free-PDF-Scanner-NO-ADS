const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright')
const {execFileSync}=require('node:child_process')
const files=path.resolve(process.env.FOLIO_WWW||path.join(__dirname,'../../www'))
const chromepkg=process.env.CHROMIUM?null:require('@sparticuz/chromium')
const results=path.resolve('results')
fs.mkdirSync(results,{recursive:true})
const log=(record)=>{console.log(JSON.stringify(record));fs.appendFileSync(path.join(results,process.argv[2]+'.jsonl'),JSON.stringify(record)+'\n')}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function group(label,run,options={}){
 const b=await chromium.launchServer({host:'127.0.0.1',executablePath:process.env.CHROMIUM||await chromepkg.executablePath(),args:['--disable-dev-shm-usage']})
 const browser=await chromium.connect(b.wsEndpoint())
 const root=b.process().pid
 let peak=0,start=0,last=0,external=[],faults=[],warnings=[],crash=false
 const sample=()=>{
   const ps=execFileSync('ps',['-eo','pid=,ppid=,rss='],{encoding:'utf8'}).trim().split('\n').map(l=>l.trim().split(/\s+/).map(Number))
   const group=new Set([root])
   for(let j=0;j<4;j++)for(const [pid,ppid] of ps)if(group.has(ppid))group.add(pid)
   const sum=ps.reduce((s,[id,_,rss])=>s+(group.has(id)?rss:0),0)
   last=Math.round(sum/1024);peak=Math.max(peak,last)
   if(peak>2400){crash=true;browser.close().catch(()=>{})}
   return last
 }
 const timer=setInterval(sample,350)
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',...options})
 context.on('page',p=>{p.on('pageerror',e=>faults.push(e.message.slice(0,200)));p.on('crash',()=>crash=true);p.on('console',m=>{if(m.type()==='error')warnings.push(m.text().slice(0,120))})})
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),file=path.resolve(files,'.'+u.pathname)
  if(u.origin!=='https://localhost'||!file.startsWith(files+'/')){external.push(u.origin);return r.abort()}
  if(!fs.existsSync(file)){faults.push('Missing '+u.pathname);return r.abort()}
  return r.fulfill({path:file})
 })
 const p=await context.newPage()
 const reset=async()=>{
  await p.goto('https://localhost/index.html')
  await p.evaluate(async()=>{await sampleReady;await document.fonts.ready;while(!db)await pause()})
  await delay(120)
 }
 const measure=async(name,fn,arg)=>{
  const t=performance.now();peak=start=sample();let details={},err,clock
  const ms=()=>Math.round(performance.now()-t)
  try{
   details=await Promise.race([p.evaluate(fn,arg),new Promise((_,no)=>clock=setTimeout(()=>no(Error('Time cap reached')),125000))])
   if(!details?.ok)err='Assertion failed'
  }catch(e){err=e.message.slice(0,310)}
  clearTimeout(clock)
  const elapsed=ms()
  sample()
  log({group:label,name,elapsed,start,peak,end:last,...details,err})
  if(crash||err==='Time cap reached')throw Error('Safety limit or renderer stopped')
 }
 try{
  await reset();log({group:label,browser:browser.version(),idleMiB:sample()})
  await run({p,measure,reset,context,delay,log})
 }catch(e){log({group:label,aborted:e.message.slice(0,300)})}
 finally{clearInterval(timer);log({group:label,external,faults,warnings:warnings.slice(0,5),crash});await browser.close().catch(()=>{});await b.close().catch(()=>{})}
}
module.exports={group}
if(require.main===module)require('./'+process.argv[2]+'.cjs')({group}).catch(e=>{console.error(e);process.exitCode=1})
