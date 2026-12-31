import {Capacitor} from '@capacitor/core'
import {Filesystem as fs,Directory} from '@capacitor/filesystem'
import {Share} from '@capacitor/share'
import {App} from '@capacitor/app'
import {safeName,writeCache} from './exports.mjs'

const directory=Directory.Cache
const root='folio-exports'
const lifetime=60*60*1000
const remove=path=>fs.rmdir({directory,path,recursive:true}).catch(()=>{})
async function prune(){
 const entries=await fs.readdir({directory,path:root}).catch(()=>({files:[]}))
 for(const {name} of entries.files){
  if(/^\d{13}-/.test(name)&&Date.now()-Number(name.slice(0,13))>lifetime)await remove(root+'/'+name)
 }
}
function encode(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result.split(',')[1])
  reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(blob)
 })
}
let sharing=false
async function save(blob,name){
 if(sharing)return false
 const folder=root+'/'+Date.now()+'-'+Math.random().toString(36).slice(2)
 sharing=true
 try{
  const title=safeName(name)
  const uri=await writeCache(fs,directory,folder+'/'+title,blob,encode)
  await Share.share({title,files:[uri],dialogTitle:'Save or share '+title})
  // Give the receiving app time to read the temporary file.
  setTimeout(()=>remove(folder),lifetime)
  return true
 }catch(error){
  await remove(folder)
  if(!/cancel/i.test(error?.message||''))window.alert('Folio could not share this file. Check available storage and try again.')
  return false
 }finally{sharing=false}
}
if(Capacitor.isNativePlatform()){
 window.FolioDevice={save,minimize:()=>App.minimizeApp()}
 if(Capacitor.getPlatform()==='android')App.addListener('backButton',()=>{
  if(!sharing)window.dispatchEvent(new Event('folio-back'))
 })
 prune()
 App.addListener('resume',prune)
}
