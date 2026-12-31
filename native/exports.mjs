// Limit the size of each bridge message even for multi-page PDFs.
export const chunkSize=512*1024
export function safeName(name){
 const clean=name.normalize().replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'-').replace(/^[. ]+/,'').trim()
 const ext=clean.match(/\.[a-z\d]{1,8}$/i)?.[0]||''
 return Array.from(clean.slice(0,clean.length-ext.length)).slice(0,60).join('')+ext || 'Folio.pdf'
}
export async function writeCache(fs,dir,path,blob,encode){
 const target={directory:dir,path}
 let uri
 for(let start=0; start<blob.size||start===0; start+=chunkSize){
  const data=await encode(blob.slice(start,start+chunkSize))
  if(!start)({uri}=await fs.writeFile({...target,data,recursive:true}))
  else await fs.appendFile({...target,data})
 }
 return uri
}
