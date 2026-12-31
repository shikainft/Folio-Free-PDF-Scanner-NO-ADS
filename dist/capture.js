function camera(){
 let stream,back=true,active=true,request=0,timer,stable=0,previous=null,torch=false,taking=false
 const [type,ic]=scanTypes.find(([name])=>name===scanMode)
 const detectPage=settings.auto&&type!=='Photo'
 modal('Scan with camera',`<div class="between liveMode"><span class="row">${icon(ic)} ${type}</span>
 ${detectPage?check('autoTake','Auto capture'):''}${ib('torch','Zap','Toggle flashlight','hidden')}</div>
 <div id="viewfinder"><video playsinline muted autoplay></video><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon fill="#3ba5ff26" stroke="#61b7ff" stroke-width="3" vector-effect="non-scaling-stroke" /></svg></div>
 <p id="cameraNote" role="status">Allow camera access to start scanning.</p><div class="between">${ib('switch','SwitchCamera','Switch camera')}${btn('take','Camera','Capture','primary','disabled')}${ib('native','Images','Choose photo')}</div>`,true)
 const v=$('video'),poly=$('#viewfinder polygon'),capture=$('[data-act=take]'),flash=$('[data-act=torch]'),note=$('#cameraNote')
 function stop(){clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());stream=null}
 cleanup=()=>{active=false;stop()}
 function frame(){
  if(!active||v.readyState<2||taking)return
  const w=v.videoWidth,h=v.videoHeight
  const s=320/Math.max(w,h),c=canvas(w*s,h*s),g=c.getContext('2d',{willReadFrequently:true})
  g.drawImage(v,0,0,c.width,c.height)
  let q=detectPage?detect(c):null
  const pixels=g.getImageData(0,0,c.width,c.height).data
  let bright=0,edges=0,total=0
  for(let y=2;y<c.height-2;y+=2)for(let x=2;x<c.width-2;x+=2){
   const k=(y*c.width+x)*4+1
   bright+=pixels[k];edges+=Math.abs(4*pixels[k]-pixels[k-4]-pixels[k+4]-pixels[k-4*c.width]-pixels[k+4*c.width]);total++
  }
  c.width=1
  const dark=bright/total<69,soft=edges/total<3
  const steady=q&&previous&&q.every(([x,y],i)=>Math.hypot(previous[i][0]-x,previous[i][1]-y)<.022)
  stable=steady&&!dark&&!soft?stable+1:0;previous=q
  const ready=stable>=5
  poly.setAttribute('points',q?q.map(([x,y])=>[x*100,y*100].join(',')).join(' '):'')
  poly.setAttribute('stroke',ready?'#35e9ab':'#61b7ff')
  const auto=$('#autoTake')?.checked
  const hint=dark?'Low light. Move nearer a light source.':!detectPage?'Frame the shot and tap Capture.':!q?'Fit all four corners inside the frame.':soft?'Check focus and hold the camera steady.':!ready?'Page detected. Hold steady…':auto?'Capturing…':'Ready to capture.'
  if(note.textContent!==hint)note.textContent=hint
  if(ready&&auto)capture.click()
 }
 async function start(){
  const turn=++request;stop();capture.disabled=true;flash.hidden=true;torch=false
  stable=0;previous=null;poly.setAttribute('points','');flash.classList.remove('lit')
  try{
   const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:back?'environment':'user'},width:{ideal:3264},height:{ideal:2448}}})
   if(!active||request!==turn)return feed.getTracks().forEach(t=>t.stop())
   stream=feed
   const track=feed.getVideoTracks()[0]
   flash.hidden=!track.getCapabilities?.().torch
   v.onloadeddata=()=>{
    if(!active||turn!==request)return
    capture.disabled=false
    const resize=()=>{
     if(!active||!v.videoWidth)return
     const scale=Math.min(1,innerHeight*.51/v.videoHeight,$('#dialog').clientWidth/v.videoWidth)
     $('#viewfinder').style.width=v.videoWidth*scale+'px'
    }
    v.onresize=resize;resize();clearInterval(timer);timer=setInterval(frame,215);frame()
   }
   v.srcObject=stream
  }catch{
   if(!active||request!==turn)return
   modal('Camera unavailable','<p>Allow camera access in device or browser settings, or take a photo using your device’s camera app and import it here.</p>'+btn('native','Camera','Choose or take a photo','primary full')+'<div style="margin-top:12px">'+btn('import','Upload','Import files','full')+'</div>')
  }
 }
 flash.onclick=async()=>{
  try{
   await stream.getVideoTracks()[0].applyConstraints({advanced:[{torch:!torch}]})
   torch=!torch;flash.classList.toggle('lit',torch);flash.setAttribute('aria-pressed',String(torch))
  }catch{flash.hidden=true}
 }
 $('[data-act=switch]').onclick=()=>{back=!back;start()}
 capture.onclick=async()=>{
  if(taking||v.readyState<2)return
  taking=true;capture.disabled=true
  const s=Math.min(1,3200/Math.max(v.videoWidth,v.videoHeight))
  const c=canvas(v.videoWidth*s,v.videoHeight*s);c.getContext('2d').drawImage(v,0,0,c.width,c.height)
  close()
  await loadFiles([c])
  c.width=1
 }
 start()
}
