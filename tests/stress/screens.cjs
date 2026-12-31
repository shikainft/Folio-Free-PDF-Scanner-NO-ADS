module.exports=async({group})=>{
await group('screens',async({measure,context,p,reset})=>{
 await context.addInitScript({path:require.resolve('axe-core/axe.min.js')});await reset()
 await p.evaluate(async()=>{window.exampleDoc=newDoc('Invoice',[await makePage(canvas(550,750))]);docs=[exampleDoc]})
 for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[844,390]]){
  await p.setViewportSize({width,height})
  for(const screen of ['home','library','toolbox','conversions','editor']){
   await measure(screen+' '+width,async({screen,width})=>{
    if(screen==='editor'){doc=exampleDoc;await editor()}else if(screen==='home')home();else if(screen==='library')library();else actions[screen]()
    await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const overflow=document.documentElement.scrollWidth-innerWidth
    let violations=[]
    if(width===390){
     const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
     violations=result.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,target:v.nodes[0].target,example:v.nodes[0].failureSummary.slice(0,200)}))
    }
    return {ok:overflow===0&&!violations.length,overflow,violations}
   },{screen,width})
  }
 }
})
}
