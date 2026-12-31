module.exports=async({group})=>{
await group('edits',async({measure,reset,p})=>{
 await p.evaluate(async()=>{
  doc=newDoc('First',[await makePage(canvas(420,600))]);await editor();await persist()
 })
 await measure('500 zoom cycles',async()=>{
  const tap=k=>document.querySelector('.previewTools [data-act='+k+']').click()
  let correct=0
  for(let i=0;i<500;i++){tap('zPlus');const up=$('[data-act=zFit]').textContent;tap('zMinus');if(up==='125%'&&$('[data-act=zFit]').textContent==='100%')correct++}
  return {ok:correct===500,correct}
 })
 await measure('40 rotations + undo + redo',async()=>{
  let correct=0
  for(const [name,n] of [['rotate',1],['undo',-1],['redo',1]])for(let i=1;i<=40;i++){
   actions[name]();if(current().rot===(40+i*n)%4)correct++
   if(i%5===0)await pause()
  }
  actions.rotate();await persist();const list=await transaction('getAll')
  return {ok:correct===120&&list[0].pages[0].rot===1,correct}
 })
 await reset()
 await measure('Reload last rotation',async()=>({ok:docs.length===1&&docs[0].pages[0].rot===1}))
 await measure('Storage failure and recovery',async()=>{
  doc=docs[0];await editor()
  const original=transaction
  let pending
  transaction=()=>new Promise((resolve,reject)=>pending=reject)
  doc.title='New title'
  const save=persist(),during=$('#savelabel').textContent
  pending(new DOMException('Storage full','QuotaExceededError'));await save
  const failed=$('#savelabel').textContent
  transaction=original
  const old=(await transaction('getAll'))[0].title
  await persist();const final=(await transaction('getAll'))[0].title
  return {ok:failed==='In this tab only'&&old==='First'&&final==='New title',during,failed,old,final}
 })
 await measure('Save disabled',async()=>{
  settings.save=false
  doc=newDoc('Temporary',[await makePage(canvas(400,500))]);await persist()
  return {ok:doc.temporary&&(await transaction('getAll')).length===1}
 })
 await reset()
 await measure('Reload after temporary edit',async()=>({ok:docs.length===1&&docs[0].title==='New title'}))
 await measure('Signature 100 strokes and clear',async()=>{
  modal('Signature','<div id="padTest"></div>')
  let result
  const strokes=Array.from({length:100},(_,j)=>[[10+j,12+j],[30+j,40+j],[150+j,100+j]])
  inkPad($('#padTest'),value=>result=value,close,{strokes})
  const click=name=>$('#padTest [data-act='+name+']').click()
  for(let i=0;i<100;i++)click('inkUndo')
  const empty=$('#padTest [data-act=useInk]').disabled
  for(let i=0;i<100;i++)click('inkRedo')
  click('erase');click('inkUndo');click('useInk');close()
  return {ok:empty&&JSON.stringify(result.strokes)===JSON.stringify(strokes),restored:result?.paths.length}
 })
})
await group('library',async({measure})=>{
 await measure('500 document cards',async()=>{
  const item=await makePage(canvas(300,400))
  docs=Array.from({length:500},(_,i)=>newDoc('Item '+(1000+i),[item]))
  library();const count=document.querySelectorAll('.shelfDoc').length,height=main.scrollHeight
  return {ok:count===500,count,height}
 })
 await measure('Shelf search',async()=>{
  const field=$('input[type=search]');field.value='Item 1234';field.dispatchEvent(new Event('input',{bubbles:true}))
  await new Promise(r=>setTimeout(r,350))
  return {ok:document.querySelectorAll('.shelfDoc').length===1&&$('#results').textContent.includes('Item 1234')}
 })
})
await group('numbers',async({measure})=>{
 await measure('Invoice OCR control and export',async()=>{
  const c=canvas(1050,150),g=c.getContext('2d'),s='Invoice total number 12343'
  g.fillStyle='white';g.fillRect(0,0,1050,150);g.fillStyle='black';g.font='600 54px Inter';g.fillText(s,30,100)
  const raw=[],w=await recognizer('English')
  try{for(let i=0;i<3;i++)raw.push((await w.recognize(c)).data.text.trim())}finally{await w.terminate()}
  doc=newDoc('Invoice',[await makePage(c)]);await editor()
  await buildPDF({title:'Copy',paper:'Fit image',quality:'High',ocr:true,ids:[0]})
  const pdf=await readPDF(output),page=await pdf.getPage(1),{items}=await page.getTextContent()
  const read=items.map(x=>x.str).join(' ').replace(/\s+/g,' ').trim()
  await pdf.destroy();close()
  return {ok:read===s&&raw.every(v=>v===s),raw,read,expected:s}
 })
})
}
