module.exports=async({group})=>{
await group('patch-review',async({measure})=>{
 await measure('Clear disk index from zero page counter',async()=>{
  const page=await makePage(canvas(500,700))
  page.scanText='Archive';page.readKey=shapeKey(page)
  doc=newDoc('Sample',[page]);await persist()
  settings.save=false;await editor();actions.rotate();library()
  $('[data-act=indexText]').click();$('[data-act=removeText]').click();$('[data-act=eraseIndex]')?.click()
  for(let i=0;i<100&&busy.open;i++)await pause()
  const original=(await transaction('getAll'))[0].pages[0]
  return {ok:original.scanText===undefined&&original.readKey===undefined&&original.rot===0&&docs[0].pages[0].rot===1}
 })
 await measure('Two overlapping saves',async()=>{
  doc=docs[0];settings.save=true;await editor()
  const original=transaction,pending=[]
  try{
   transaction=()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))
   const a=persist(),b=persist()
   pending[0].reject(new Error('Quota'));await a
   const during=$('#savelabel').textContent
   pending[1].resolve();await b
   const final=$('#savelabel').textContent
   return {ok:during==='Saving…'&&final==='Saved on this device',during,final}
  }finally{transaction=original}
 })
 await measure('Searchable PDF warning',async()=>{
  await buildPDF({title:'Copy',paper:'A4',quality:'Balanced',ocr:true,ids:[0]})
  const warned=dialog.textContent.includes('misread numbers')
  const ready=!!output
  close();return {ok:warned&&ready,warned,ready}
 })
})
}
