const $=id=>document.getElementById(id)
function seekHost(request,top){
 parent.scrollTo(typeof request==='object'?request:{top,behavior:'instant'})
}
// A scroll-driven aperture keeps two faces (or two sets of subtitles)
// from showing through each other in the middle of a dissolve. The same
// scroll position gives the same image on the way back.
function aperture(layer,amount,origin){
 const iris=amount>0&&amount<1&&!reduced
 if(iris){
   const stop=(120*amount-20).toFixed(2)
   const mask='radial-gradient(ellipse farthest-corner at '+origin+', black '+stop+'%, transparent '+(+stop+20)+'%)'
   layer.style.maskImage=mask
   layer.style.webkitMaskImage=mask
 }else if(layer.style.maskImage||layer.style.webkitMaskImage){
   layer.style.maskImage=layer.style.webkitMaskImage=''
 }
}
// Shared, reversible scroll timeline. 3..6 represent the 10.4-screen journey;
// neither the watch nor auto-play creates a second scroll container.
const travelUnits=10.4/.82
const railUnits=6.4,railStart=travelUnits+4
function distanceAt(n){
 if(n<=6)return n<=3?n:3+(n-3)*travelUnits/3
 if(n<=7)return n-3+travelUnits
 if(n<=7.8)return railStart+(n-7)*railUnits/.8
 return railStart+railUnits+(n<=8?(n-7.8)*5:1+(n-8)*1.52)
}
function beatAt(x){
 if(x<=railStart)return x<=3?x:x<=3+travelUnits?3+3*(x-3)/travelUnits:x-travelUnits+3
 if(x<=railStart+railUnits)return 7+.8*(x-railStart)/railUnits
 const y=x-railStart-railUnits
 return y<=1?7.8+.2*y:8+(y-1)/1.52
}
const dayFilm=window.dayFilm=(()=>{
 const layer=$('dayLayer'),frame=$('dayPlayer'),stage=$('stage'),splash=$('sunlit'),prelude=$('dayPrelude')
 let started=false,front=false,bootAt=0,lastAlpha=-1,enteredAt=0,schedule=0
 // The day player owns playback, including easing, its clock and the final
 // bouquet. Only request a start once, on a fresh entrance at sunrise.
 let sunrise=false,stillAt=0
 function disarm(event){
  // setAmbience mirrors an enabled header via sound.click() during entry.
  if(event?.type==='click'&&event.target.id==='sound'&&!event.isTrusted)return
  sunrise=false
 }
 function load(){
  if(started)return
  started=true
  // Events in the inner document never bubble to this one. Its controls
  // already handle pause and seek, so only withdraw a pending start here.
  frame.addEventListener('load',()=>{
   for(const type of ['pointerdown','click','keydown','touchstart']){
    frame.contentWindow?.addEventListener(type,disarm,{capture:true,passive:true})
   }
  },{once:true})
  startDay(frame)
 }
 const read=()=>Math.max(0,Math.min(1,(parent.scrollY/unit-3)/travelUnits))
 const seek=t=>seekHost({top:(3+t*travelUnits)*unit,behavior:'instant'})
 function lock(modal){
  document.documentElement.style.overflow=modal?'hidden':''
 }
 function interrupt(event){
  // Trackpad momentum can keep crossing the title after it comes to the
  // front. Let it settle at sunrise, but pause an already running film.
  if(event?.type!=='wheel')disarm()
  if(front)frame.contentWindow?.pauseJourney?.()
 }
 addEventListener('lk-navigate',disarm)
 for(const signal of ['wheel','touchstart','keydown'])addEventListener(signal,interrupt,{passive:true})
 const edge=(a,b,x)=>{const v=Math.min(1,Math.max(0,(x-a)/(b-a)));return v*v*(3-2*v)}
 // Scrub in either direction. A click or flick can cross the dissolve in
 // one frame, so keep the line readable at the opening shot only. Scrolling
 // further releases it immediately, without a timer ever moving the page.
 let previousBeat=0,openedAt=null,lettersAt=null
 function chapterTitle(n,now){
  if(!prelude)return 0
  if(n<=2.17||n>=3.09){
    openedAt=lettersAt=null
  }else{
    if(previousBeat<=2.17)lettersAt=now
    if(previousBeat<2.44&&n>=2.44)openedAt=now
  }
  previousBeat=n
  const reading=openedAt===null?0:1-edge(1350,2060,now-openedAt)
  const amount=reduced?+(n>=2.46&&n<3.09):
    edge(2.17,2.46,n)*Math.max(1-edge(2.52,2.68,n),reading*(1-edge(3,3.09,n)))
  if(amount || prelude.style.visibility==='visible'){
    prelude.style.visibility=amount?'visible':'hidden'
    prelude.style.opacity=String(amount)
    prelude.style.pointerEvents=reduced||amount<=.35?'none':'auto'
    // Let the sunrise lead the lettering, including on a one-frame jump.
    const reveal=lettersAt===null?1:edge(100,450,now-lettersAt)
    prelude.style.setProperty('--letters',String(reduced?1:reveal))
  }
  return amount
 }
 function show(n,now){
  if(n!==previousBeat)stillAt=now+180
  if(n<previousBeat||n>=3.09)disarm()
  const title=chapterTitle(n,now)
  if(!started){
    if(n>=2.08&&n<6.9)load()
    else if(n>=1.95&&n<2.08){
      if(!schedule)schedule=now+420
      if(now>schedule)load()
    }else schedule=0
  }
  const inFrame=n>2.1&&n<6.9
  dayFilm.active=inFrame
  const shown=n>=2.46&&n<=6.54
  const light=edge(2.16,2.67,n)*(1-edge(6.61,6.85,n))
  if(front!==shown){
    front=shown
    stage.inert=front
    if(front){
      sunrise=!reduced&&n<3.09
      frame.contentWindow?.enterJourney?.()
      enteredAt=now
    }
    else{
      frame.contentWindow?.stopJourney?.();lock(false)
      if(document.activeElement===frame)frame.blur()
    }
  }
  const blocked=!front||(!reduced&&title>.35)
  if(layer.inert!==blocked)layer.inert=blocked
  if(!inFrame&&lastAlpha===0)return 0
  const world=inFrame?frame.contentDocument?.getElementById('world'):null
  if(world?.dataset.actor&&!bootAt)bootAt=now
  const ready=bootAt?(reduced?1:edge(bootAt,bootAt+380,now)):0
  if(world?.dataset.actor==='failed')frame.style.opacity='1'
  else frame.style.opacity=String(ready)
  // Wait for the title, first render and scroll momentum to finish. Keep
  // reverse scrubbing, explicit pauses and later chapters entirely manual.
  if(sunrise&&front&&n>=2.69&&now>=stillAt&&!title&&ready===1&&
     world?.dataset.actor==='baked'&&!document.hidden&&
     !document.querySelector(':active')&&!parent.document.querySelector(':active')){
    disarm()
    frame.contentDocument.getElementById('play')?.click()
  }
  const exposure=n<3?light*Math.max(ready,edge(2.39,2.65,n)):light
  if(lastAlpha!==exposure){
    aperture(layer,n<3?exposure:1,'68% 37%')
    layer.style.opacity=String(n<3&&!reduced?edge(.02,.45,exposure):exposure)
    layer.style.visibility=exposure>0?'visible':'hidden'
    layer.style.pointerEvents=front?'auto':'none'
    lastAlpha=exposure
  }
  if(inFrame){
    const halo=Math.sin(Math.PI*light)
    const cover=front?(1-ready)*edge(enteredAt,enteredAt+270,now):0
    splash.style.opacity=String(reduced?0:Math.min(1,halo*.55+cover*.32))
    splash.style.transform='translateX('+((n<3?1:-1)*(light-.5)*23)+'%)'
    frame.style.transform=reduced||light===1?'none':'scale('+(1+.065*(1-light))+')'
    $('dawnText').style.opacity=String(cover*(reduced?1:1-title)*(1-edge(6.2,6.54,n)))
  }
  return light
 }
 // A direct jump to FAQ skips show() for all remaining chapters.
 function leave(){
  disarm()
  front=film.active=false
  previousBeat=0
  openedAt=lettersAt=null
  frame.contentWindow?.stopJourney?.()
  lock(false)
 }
 const film={active:false,read,seek,lock,show,load,interrupt,leave,go(n){interrupt();go(n)}}
 return film
})()
