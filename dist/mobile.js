// The same navigation is used in the installed app and on narrow screens.
;(()=>{
 const tabs=[
  ['home','House','Home'],['library','FolderOpen','Files'],
  ['camera','ScanLine','Scan'],['toolbox','LayoutGrid','Tools'],
  ['conversions','ArrowRightLeft','Convert']
 ]
 const bar=document.createElement('nav')
 bar.id='phoneTabs'
 bar.setAttribute('aria-label','Main tabs')
 bar.innerHTML=tabs.map(([action,symbol,title])=>btn(action,symbol,title,'plain')).join('')
 bar.firstElementChild.setAttribute('aria-current','page')
 main.after(bar)
 function hub(screen,content){
  clearBase()
  doc=null;src=null;output=null;toolFiles=[]
  show(screen,content())
 }
 actions.toolbox=()=>hub('toolbox',quickTools)
 actions.conversions=()=>hub('conversions',convertSection)
 window.addEventListener('folio-back',()=>{
  if(busy.open)return
  if(dialog.open){
   if(dialog.requestClose)dialog.requestClose()
   else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))close()
  }else if(mode==='editor')actions.back()
  else if(mode!=='home')home()
  else window.FolioDevice?.minimize()
 })
})()
