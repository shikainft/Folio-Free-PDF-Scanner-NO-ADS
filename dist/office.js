// Stream only the parts used by the document readers. Count actual output bytes
// before retaining each chunk, including archives without declared entry sizes.
async function readOfficeParts(file,allowed,perFile,totalLimit,maxEntries=4096){
 const files=Object.create(null)
 let count=0,total=0,open=0
 const reject=()=>{throw Error('This Office file is incomplete, unsupported or too large. Try a smaller, unlocked copy.')}
 const archive=new fflate.Unzip(entry=>{
  if(++count>maxEntries)reject()
  const name=entry.name
  if(!allowed.test(name))return
  if(Object.hasOwn(files,name)||/[\\\x00-\x1f]/.test(name)||name.split('/').some(s=>!s||s==='.'||s==='..'))reject()
  if(entry.originalSize>perFile||entry.originalSize>totalLimit-total)reject()
  files[name]=null
  open++
  const parts=[]
  let bytes=0
  entry.ondata=(err,chunk,last)=>{
   if(err||!chunk)reject()
   bytes+=chunk.length
   total+=chunk.length
   if(bytes>perFile||total>totalLimit)reject()
   if(chunk.length)parts.push(chunk.slice())
   if(last){
    if(entry.originalSize!=null&&bytes!==entry.originalSize)reject()
    const result=new Uint8Array(bytes)
    let offset=0
    for(const piece of parts){result.set(piece,offset);offset+=piece.length}
    files[name]=result
    parts.length=0
    open--
   }
  }
  entry.start()
 })
 archive.register(fflate.UnzipInflate)
 try{
  // Use small pushes so one compressed chunk cannot expand the entire file.
  const input=new Uint8Array(await file.arrayBuffer())
  for(let offset=0;offset<input.length;offset+=4096)
   archive.push(input.subarray(offset,offset+4096),offset+4096>=input.length)
  if(open||!total)reject()
 }catch{reject()}
 return files
}

async function readWorkbookParts(file){
 // ExcelJS reads the whole supplied ZIP. Give it only the bounded parts used
 // for cell values, formatting and worksheet visibility, excluding media and macros.
 const allowed=/^(?:\[Content_Types\]\.xml|_rels\/\.rels|xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|theme\/theme\d+\.xml|worksheets\/sheet\d+\.xml))$/
 const files=await readOfficeParts(file,allowed,24e6,48e6)
 if(!files['xl/workbook.xml'])throw Error('Choose an unlocked Excel workbook saved as .xlsx.')
 for(const data of Object.values(files)){
  const xml=fflate.strFromU8(data)
  if(/<!DOCTYPE|<!ENTITY|\x00/i.test(xml))throw Error('Unsupported Excel XML.')
 }
 return fflate.zipSync(files,{level:0})
}
