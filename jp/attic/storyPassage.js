import {catalogue} from './stories.js'
// Vertical motion features six covers. Horizontal swipes browse the entire
// catalogue in place. Taps and Enter never open a story or interrupt the film.
import {makeStage} from './orbitStage.js'
const sample=[
 [0,'青春・学園','遠回りの恋、30日目','ひと月も一緒に船で帰った彼の家は、\n実は、乗り場のすぐそばだった。'],
 [6,'中華幻想','心に問う','桃の木の下で目覚めたあなた。\n三百年の修行で得たのは、誰かの記憶。'],
 [1,'中華サイバーパンク','僕を誰かの代わりにしないで','味覚のない彼は、毎晩の献立を覚えている。\n今夜、誰かが彼の心臓を買いに来る。'],
 [9,'あやかし奇譚','私を追ってきた妖狐の彼','恋に囚われた千年の妖狐が訪ねてきた。\nあなたが、別れ方を教える番だ。'],
 [3,'宇宙ファンタジー','星間刑務所長の手引き','星間刑務所で迎えた最初の夜。\n立入禁止区域から、救難信号が届いた。'],
 [15,'異能学園','極峰学院','ここで過ごせるのは、たった一年。\nヒーローか、悪役か。ルールごと変える？']
]
const tones=[
 [[.058,.135,.282],[1.,.625,.324]],[[.138,.09,.19],[1.,.505,.535]],
 [[.044,.133,.221],[.18,.808,.975]],[[.111,.105,.192],[1.,.569,.243]],
 [[.08,.076,.218],[.613,.569,1.]],[[.066,.116,.216],[.41,.701,1.]]
]
const app=document.getElementById('stories')
const id=s=>document.getElementById(s)
const stop=x=>Math.max(0,Math.min(1,x)),lerp=(x,y,t)=>x+(y-x)*t
const ease=(a,b,x)=>{let t=stop((x-a)/(b-a));return t*t*(3-2*t)}
const quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
const ids=sample.map(a=>a[0])

let web,items,focus=-1,selected=-1,swipe=0,target=0
let pinch=null,clock=0,then=0,hot=false,tween=null,drift=0,prev=-1,snap=0,dy=0,dx=0,x=0,y=0,freeze=0,moving=0
const limit=sample.length-1
const at=i=>distanceAt(7+i*.8/limit)*unit
const wrap=i=>(i%ids.length+ids.length)%ids.length
let gesture=null
function init(){
 items=catalogue
 app.innerHTML=`
  <canvas id="vault" role="group" tabindex="0" aria-label="左右にスワイプ、または左右の矢印キーで物語を切り替えます"></canvas>
  <div class="sp-fade"></div>
  <div class="sp-feature">
   <h2 class="sp-heading">彼と巡る、<span>100以上の物語</span></h2>
   <p class="sp-hint" aria-hidden="true"><span>左右にスワイプ</span><span>左右にドラッグ</span>して物語を選ぶ</p>
   <div class="sp-copy">
    <div class="sp-brow" id="storyKind"></div>
    <h3 id="storyTitle" aria-live="polite"></h3>
    <div id="storyPitch"></div>
   </div>
  </div>
  <div class="sp-wash"></div>`
 const featured=new Set(ids)
 ids.push(...items.map(a=>a.i).filter(i=>!featured.has(i)))
 web=makeStage(id('vault'),items,ids)
 const canvas=id('vault')
 addEventListener('lk-navigate',()=>{if(hot){tween=pinch=gesture=null;snap=0;freeze=performance.now()+1700}})
 canvas.onpointerdown=e=>{
  if(e.button!==0)return
  pinch={x:e.clientX,y:e.clientY,base:drift,offset:swipe,axis:'',id:e.pointerId}
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(!hot)return
  dx=e.clientX/innerWidth-.5;dy=.5-e.clientY/innerHeight
  if(!pinch)return
  const d=e.clientX-pinch.x,b=e.clientY-pinch.y
  if(!pinch.axis&&Math.max(Math.abs(d),Math.abs(b))>8)pinch.axis=Math.abs(d)>Math.abs(b)?'x':'y'
  if(pinch.axis==='x'){
    tween=null;snap=0;swipe=pinch.offset-d/Math.max(180,innerWidth*.34)
  }else if(pinch.axis==='y'&&e.pointerType==='mouse'){
    tween=null;seekHost({top:at(pinch.base)-b*1.65,behavior:'instant'})
  }
 }
 function release(){
   if(!pinch)return
   const delta=swipe-pinch.offset
   if(pinch.axis==='x'&&Math.abs(delta)>.13)target=Math.round(pinch.offset)+Math.sign(delta)*Math.max(1,Math.round(Math.abs(delta)))
   pinch=null
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release
 canvas.onpointerleave=()=>{dx=dy=0}
 for(const event of ['wheel','touchstart'])addEventListener(event,e=>{
   if(!hot)return
   tween=null;snap=0
   const now=performance.now()
   if(event==='touchstart'||!gesture||now-gesture.time>215)gesture={from:drift,time:now,busy:event==='touchstart',touch:event==='touchstart'}
   else gesture.time=now
 },{passive:true})
 for(const event of ['touchcancel','touchend'])addEventListener(event,()=>{
   if(!gesture||!gesture.touch)return
   gesture.busy=false
   if(!tween&&hot)snap=performance.now()+175
 },{passive:true})
 addEventListener('keydown',e=>{
  if(!hot||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();target+=e.key==='ArrowLeft'?-1:1
  }else if(['ArrowDown','ArrowUp','PageUp','PageDown'].includes(e.key)){
    e.preventDefault()
    const delta=e.key==='ArrowUp'||e.key==='PageUp'?-1:1
    if(focus+delta<0)travel(6)
    else if(focus+delta>limit)travel(8)
    else navigate(focus+delta)
  }
 })
}
function travel(n){
 tween=gesture=pinch=null;snap=0;freeze=performance.now()+1700;go(n)
}
function navigate(i){
 const end=Math.max(0,Math.min(limit,i))
 snap=0;gesture=pinch=null;tween={base:drift,end,when:performance.now(),ms:quiet?1:510+165*Math.abs(end-drift)}
}
function select(j,position){
 focus=j;selected=ids[wrap(position)]
 const item=items[selected],feature=sample.find(s=>s[0]===selected)
 id('storyKind').textContent=feature?.[1]||item.tags[0]||'あらすじ'
 id('storyTitle').textContent=item.title
 const clean=item.intro.replace(/\s+/g,' ').trim()
 id('storyPitch').textContent=feature?.[3]||(clean.length>42?clean.slice(0,41)+'…':clean)
 app.dataset.story=selected
}
export function drawStories(p,now){
 const inside=p>6.12&&p<7.993
 if(!inside){
  if(!app.hidden){app.hidden=true;app.inert=true;hot=false;then=0;tween=null;pinch=null;snap=0;swipe=target=0;gesture=null}
  return
 }
 if(!web)init()
 const was=hot
 hot=p>=6.54&&p<7.91
 app.inert=!hot;app.hidden=false
 if(was&&!hot){tween=null;snap=0;pinch=null}
 const dt=then?Math.max(0,Math.min(.095,(now-then)/1000)):0
 const entry=ease(6.14,6.92,p),exit=ease(7.8,7.995,p)
 let n=limit*stop((p-7)/.8);if(Math.abs(n-Math.round(n))<.0018)n=Math.round(n)
 if(tween){
  const v=stop((now-tween.when)/tween.ms),f=v*v*(3-2*v)
  n=lerp(tween.base,tween.end,f)
  seekHost({top:at(n),behavior:'instant'})
  if(v>=1){tween=null;snap=0}
 }else if(Math.abs(prev-n)>.0002){
  if(hot&&now>freeze&&p>7&&p<7.8)snap=now+(gesture?.touch?165:290)
 }else if(snap&&now>snap&&!pinch&&!gesture?.busy&&hot){
  snap=0
  const from=gesture?.from??n,delta=n-from
  let nearest=Math.round(n)
  if(gesture&&Math.abs(delta)>(gesture.touch?.085:.096)&&Math.abs(delta)<.54&&Math.abs(from-Math.round(from))<.115)nearest=Math.round(from)+Math.sign(delta)
  if(gesture?.touch&&p>7.8+.018&&from>limit-.13)travel(8)
  else if(gesture?.touch&&p<6.91&&from<.13)travel(6)
  else if(Math.abs(n-nearest)>.018)navigate(nearest)
  gesture=null
 }
 if(!then||quiet||tween)drift=n
 else drift=lerp(drift,n,1-Math.exp(-dt*12))
 if(Math.abs(n-drift)<.002)drift=n
 if(pinch?.axis!=='x')swipe=quiet?target:lerp(swipe,target,1-Math.exp(-dt*14))
 if(Math.abs(target-swipe)<.001)swipe=target
 const position=drift+swipe,j=Math.round(drift),nearest=Math.round(position)
 if(j!==focus||selected!==ids[wrap(nearest)])select(j,nearest)
 moving=lerp(moving,Math.abs(n-prev)/Math.max(.02,dt),.23)
 prev=n;then=now;clock+=quiet?0:dt
 const transition=Math.abs(position-nearest)
 const a=ease(.214,.396,transition)
 const reveal=ease(6.19,6.77,p)
 if(typeof aperture==='function')aperture(app,reveal,innerWidth<innerHeight?'41% 56%':'47% 58%')
 const sceneOpacity=(quiet?reveal:ease(0,.42,reveal))*(1-ease(7.886,7.993,p))
 app.style.opacity=sceneOpacity
 app.style.setProperty('--sp-vis',ease(6.52,6.86,p)*(1-ease(7.816,7.91,p)))
 app.style.setProperty('--sp-hint',String(1-ease(.02,.46,Math.abs(swipe))))
 app.style.setProperty('--sp-copy',1-a*.98)
 app.style.setProperty('--sp-slip',((nearest-position)*48).toFixed(2)+'px')
 app.style.setProperty('--sp-flash',String(quiet?0:.25*Math.sin(exit*PI)+.10*Math.sin(entry*PI)))
 x=lerp(x,quiet?0:dx,1-Math.exp(-dt*5.5));y=lerp(y,quiet?0:dy,1-Math.exp(-dt*5.5))
 const l=wrap(Math.floor(position))%tones.length,end=wrap(Math.floor(position)+1)%tones.length,blend=ease(.06,.94,position-Math.floor(position))
 const inks=tones[l].map((c,h)=>c.map((v,g)=>lerp(v,tones[end][h][g],blend)))
 web.paint({t:clock,n:position,dt,width:innerWidth,height:innerHeight,dx:x,dy:y,entry,exit,open:0,pick:nearest,handoff:0,speed:Math.min(1,moving),inks})
 app.dataset.pos=drift.toFixed(3)
}
const PI=Math.PI
