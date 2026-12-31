module.exports=async({group})=>{
await group('index',async({measure,reset})=>{
 await measure('Index original',async()=>{
  const c=canvas(1000,400),g=c.getContext('2d')
  g.fillStyle='white';g.fillRect(0,0,1000,400);g.fillStyle='black';g.font='600 64px Inter';g.fillText('Folio archive',80,180)
  doc=newDoc('Sample',[await makePage(c)]);await persist();library();await readScans()
  const text=(await transaction('getAll'))[0].pages[0].scanText
  return {ok:/archive/i.test(text),text}
 })
 await measure('Clear recognized text after temporary rotation',async()=>{
  settings.save=false;doc=docs[0];await editor();actions.rotate();library()
  $('[data-act=indexText]').click()
  const button=$('[data-act=removeText]'),visible=!!button?.getClientRects().length
  button?.click()
  const confirmation=!!$('[data-act=eraseIndex]')
  const text=(await transaction('getAll'))[0].pages[0].scanText
  const screenCount=docs[0].pages.filter(indexed).length
  close()
  return {ok:visible&&confirmation,visible,confirmation,text,screenCount}
 })
 await reset()
 await measure('Clear recognized text after reload',async()=>{
  library();$('[data-act=indexText]').click();$('[data-act=removeText]')?.click()
  const confirmation=!!$('[data-act=eraseIndex]')
  $('[data-act=eraseIndex]')?.click()
  for(let i=0;i<100&&busy.open;i++)await pause()
  const cleared=(await transaction('getAll'))[0].pages[0].scanText===undefined
  return {ok:confirmation&&cleared,confirmation,cleared}
 })
})
}
