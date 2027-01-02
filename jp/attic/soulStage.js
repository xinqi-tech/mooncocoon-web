import {drawStories} from './storyPassage.js?v=20270101-3'
// A single scroll clock controls the cut, the push through the stone and
// the pullback. A click plays that same path, so a wheel can take over.
import * as T from './three.js'
import {optics, pigments,vertex,light} from './soulOptics.js?v=20270101-5'
import {createPortrait} from './portrait.js?v=20270101-3'
const root=$('atelier'),surface=$('stoneLight'),canvas=$('figure'),picker=$('picker'),panel=$('couture'),main=$('stage')
const clamp=x=>Math.min(1,Math.max(0,x)),S=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},mix=(a,b,k)=>a+(b-a)*k
const stationary=matchMedia('(prefers-reduced-motion: reduce)').matches
const U=value=>({value}),pointer={x:0,y:0,dx:0,dy:0}
let actor,portrait,ready=false,prior,foldTex,tick=0,foldStart=-8
let view,renderer,studio,cam,uni,oldW,oldH,oldScale,last=0,k=0,hover=-1,flight=null,expanded=false,phase=0
let snapAt=0,snapFrom=0,direction=0,scrubbing=false,wasVisible=false,attempted=false,fromClick=false
const base=[
 ["墨玉","無口で一途","寒くない？　……手、貸して。","法医学者","#b2d5ff"],
 ["琥珀","まっすぐで情熱的","君が待ってるなら、走って帰るよ！","体育系の大学院生","#ffcf80"],
 ["紫翎","いたずら好き","君に花を贈るのに、口実がいる？","バーテンダー","#d9b7ff"],
 ["翡","穏やかで繊細","この光、君にも見せたかったんだ。","フリーの写真家","#95edd2"]
]
const anchors2D=[[.207,-.01],[.065,.019],[.003,-.193],[.013,-.351]]
const shades=[0,7,4,6]
const wardrobes=base.map((_,i)=>({role:i,hair:i,outfit:i,color:shades[i]})),over=base.map(()=>0)
// These portraits back up the fitting room, not the four souls. Keep
// their downloads out of the opening and warm them on the first scroll.
const stills=[]
function prepareStills(){
 if(stills.length)return
 for(const id of ['4016ca2a828c6ef9','a6fc67e23964d1c9','8a10a26f10b69bbe','d55ae03727e53aa2']){
  const im=new Image()
  im.fetchPriority='low'
  im.src='../../who-i-love/assets/'+id+'.webp'
  stills.push(tex(im))
 }
}
const neutral='気になる魂を選んで'
picker.innerHTML='<div id="choices" role="group" aria-label="魂を選ぶ"></div><p id="discover" aria-live="polite">'+neutral+'</p><h2 id="who">性格も、見た目も、あなた好みに。</h2>'
const row=(name,key,items)=>'<div role="group" aria-label="'+name+'"><b>'+name+'</b>'+items.map((item,i)=>'<button data-fit="'+key+'" value="'+i+'">'+item+'</button>').join('')+'</div>'
const palette=['月白','ミント','ミストブルー','桜色','藤色','緋色','淡い金色','栗色','墨色']
const colors=['#eeeef4','#93dac3','#82a8d6','#f39bac','#a976d8','#c64350','#e4c380','#794739','#191821']
panel.innerHTML=`
 <div id="summary"><div id="signature"><i></i><span></span></div>
 <h2 id="chosen" tabindex="-1"></h2><p id="vignette"></p>
 <button id="unfold" aria-controls="wardrobe" aria-expanded="false">髪と服を変える<i></i></button>
 <div id="wardrobe" hidden>
 ${row('髪型','hair',['ロング','ショート','横分け','ゆる巻き'])}
 <div class="tone" role="group" aria-label="髪色"><b>髪色</b>${palette.map((item,i)=>'<button aria-label="'+item+'" title="'+item+'" data-fit="color" value="'+i+'" style="--hue:'+colors[i]+'"><i></i></button>').join('')}</div>
 ${row('衣装','outfit',['夜の正装','ブルゾン','舞台衣装','トレンチ'])}
 <button id="restore">元のスタイルに戻す</button>
 </div></div>
 <div id="turn"><button id="again">←　魂を選び直す</button><button id="nextDay">彼の一日　↓</button></div>`
const fits=[...panel.querySelectorAll('[data-fit]')]
function fit(){
 const f=wardrobes[k]
 panel.style.setProperty('--tone',base[k][4])
 $('signature').lastElementChild.textContent=base[k][1]+' ・ '+base[k][3]
 $('chosen').textContent=base[k][0]
 $('vignette').textContent='「'+base[k][2]+'」'
 for(const b of fits)b.setAttribute('aria-pressed',String(f[b.dataset.fit]===+b.value))
 $('restore').disabled=f.hair===k&&f.outfit===k&&f.color===shades[k]
}
function toggle(b){
 expanded=b
 panel.classList.toggle('open',b)
 $('unfold').setAttribute('aria-expanded',b)
 $('wardrobe').hidden=!b
}
$('unfold').onclick=()=>{
 actor?.retry(wardrobes[k])
 toggle(!expanded)
}
function alter(update){
 Object.assign(wardrobes[k],update);fit()
 actor.select(wardrobes[k])
}
$('restore').onclick=()=>alter({hair:k,outfit:k,color:shades[k]})
for(const b of fits)b.onclick=()=>{
 if(wardrobes[k][b.dataset.fit]!==+b.value)alter({[b.dataset.fit]:+b.value})
 else actor?.retry(wardrobes[k])
}
function hint(j){
 if(hover===j)return
 hover=j
 $('discover').textContent=j<0?neutral:base[j][1]+' ・ '+base[j][3]
 $('discover').style.color=j<0?'':base[j][4]
 picker.classList.toggle('lit',j!==-1)
}
function choose(j,keyboard=false){
 if(flight)return
 k=j;hint(j);fit();toggle(false);foldStart=-10
 actor?.select(wardrobes[k])
 fromClick=keyboard;snapAt=0
 if(stationary){seekHost(0,unit*2);return}
 flight={at:0,from:Math.max(.9,parent.scrollY/unit),to:2,duration:2470}
}
const hits=base.map(([label,token],j)=>{
 const b=document.createElement('button')
 b.className='treasure'
 b.setAttribute('aria-label',label+'、'+token);b.style.setProperty('--soul',base[j][4])
 b.onpointerenter=()=>hint(j)
 b.onpointerleave=b.onblur=()=>{if(hover===j&&!flight)hint(-1)}
 b.onfocus=()=>hint(j)
 b.onclick=e=>choose(j,e.detail===0)
 b.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();hits[(j+(e.key==='ArrowRight'?1:3))%4].focus({preventScroll:true})}}
 $('choices').append(b);return b
})
fit()
function cancel(){flight=null;snapAt=0}
function reverse(keyboard){
 cancel();fromClick=keyboard;toggle(false)
 if(stationary)seekHost(0,unit)
 else {let from=Math.max(1,parent.scrollY/unit);flight={at:0,from,to:1,duration:Math.max(100,(from-1)*1260)}}
}
$('again').onclick=e=>reverse(!e.detail)
$('nextDay').onclick=()=>{cancel();go(3)}
addEventListener('lk-navigate',cancel)
addEventListener('pointermove',e=>{
 pointer.dx=2*e.clientX/innerWidth-1;pointer.dy=1-2*e.clientY/innerHeight
},{passive:true})
addEventListener('wheel',cancel,{passive:true})
addEventListener('touchstart',()=>{scrubbing=true},{passive:true})
addEventListener('touchmove',cancel,{passive:true})
for(const e of ['touchend','touchcancel'])addEventListener(e,()=>{scrubbing=false},{passive:true})
addEventListener('keydown',e=>{
 if(root.hidden)return
 if(e.key==='Escape'){
  if(expanded){toggle(false);$('unfold').focus({preventScroll:true})}
  else if(flight||phase>.01)reverse(true)
  else go(0)
 }
 if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))cancel()
})

function tex(image){
 const t=new T.Texture(image);t.minFilter=T.LinearFilter;t.generateMipmaps=false
 if(image.complete)t.needsUpdate=true
 else image.addEventListener('load',()=>t.needsUpdate=true,{once:true})
 return t
}
const texCanvas=c=>{const t=new T.CanvasTexture(c);t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t}

const silk=light+`varying vec2 v;
 uniform sampler2D person,previous;uniform float real,ratio;
 uniform vec2 frame,origin,focus,pin;
 uniform vec3 tint;
 uniform float height,clock,zoom,wipe,phone,pinsize,open;
 float beam(float d,float s){return exp(-sq(d/s));}
 float glow(vec2 q){return exp(-dot(q,q));}
 void main(){
   vec2 p=(v-.5)*frame/zoom+focus;
   float grain=h2(gl_FragCoord.xy)-.5;
   float x=p.x/frame.x+.5;
   float d=p.y-.95*p.x+.02*sin(clock*.31);
   vec3 c=normalize(tint*vec3(1.,.94,.89)+.12);
   vec3 deep=c*vec3(.073,.091,.13)+vec3(.01,.013,.033);
   vec3 silk=mix(deep,c*.479+.073,smoothstep(.13,1.26,x+.22*p.y));
   float key=beam(d+.204,.304)+.465*beam(d+.518,.085)+.38*beam(d+.689,.285);
   silk+=key*(vec3(.21,.196,.167)+c*.125)*smoothstep(.32,1.,x);
   silk+=c*.102*beam(d-.342,.081)*smoothstep(.05,.96,x);
   silk+=c*.066*beam(d-.166,.028)*smoothstep(.13,1.,x);
   silk+=c*.091*glow((p-vec2(-.29,.25))/.39);
   silk*=.89+.11*sin(8.65*d+sin(d*4.83+clock*.18));
   silk*=.65+.24*smoothstep(.07,.83,x);
   vec2 dust=p+vec2(.012*clock,-.023*clock);
   silk+=(.51+c*.41)*stars(dust*25.1,.029,.139,clock)*.49;
   silk+=c*.29*bell((p-origin-vec2(.17,.174))*2.27);
   vec2 uv=(p-origin)/vec2(height,height)+.5;
   if(real<.5)uv=vec2((uv.x-.5)/ratio+.5,1.-(1.-uv.y)*.445);
   float onImage=step(.0,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
   vec4 fg=texture2D(person,uv);
   if(real>.5 && fg.a>.98 && wipe>=.999){
    // Restore line contrast only inside the opaque drawing, not the rim light.
    vec2 px=1./vec2(textureSize(person,0));
    vec3 nearColor=(texture2D(person,uv+px).rgb+texture2D(person,uv-px).rgb+
      texture2D(person,uv+vec2(px.x,-px.y)).rgb+texture2D(person,uv+vec2(-px.x,px.y)).rgb)*.25;
    fg.rgb+=clamp((fg.rgb-nearColor)*.37,-.046,.046);
   }
   float effect=0.;
   if(wipe<.999){
    float edge=(1.-uv.y)+uv.x*.22-wipe*1.58+.16+.022*sin(20.*uv.x);
    float shift=smoothstep(-.08,.08,edge);
    fg=mix(fg,texture2D(previous,uv),shift);

    effect=beam(edge,.049);
   }
   float a=fg.a*onImage;
   if(phone>.5)a*=smoothstep(0.,.063,uv.y);
   vec2 delta=vec2(-.003,-.002);
   float edge=max(0.,a-texture2D(person,uv+delta).a);
   vec3 color=fg.rgb*(.941+(.05+.066*key)*c);
   color+=(.25*c+.27)*edge+.056*c*key*smoothstep(.4,1.,uv.x)+effect*(.35*c+.25);
   float shadow=texture2D(person,uv+vec2(.022,.01)).a;
   silk*=1.-.075*shadow*onImage;
   vec3 col=mix(silk,color,a);
   if(phone>.5){
    float lower=max(.307+open*.134,origin.y-.5*height+.511);
    float under=1.-smoothstep(lower,lower+.165,v.y);
    col=mix(col,deep,under*(1.-smoothstep(1.,2.2,zoom)));
   }
   vec2 heart=(p-pin)/pinsize;
   float lens=clamp((zoom-1.)*.23,0.,1.);
   float residue=.18+.085*sin(clock*1.4);
   col+=glint(heart,.036)*(.54+.55*c)*(residue*(1.-phone)+.88*lens);
   col+=c*bell(heart*vec2(4.1,3.8))*(.033+.394*lens);
   col+=c*bell(heart*vec2(1.56,54.))*.15*lens;
   col*=1.-.28*smoothstep(.73,1.,v.x)*smoothstep(.76,.982,v.y);
   col*=1.-(.27+.3*smoothstep(.67,.94,v.x))*(1.-smoothstep(.0,.168,v.y));
   float thread=sin((uv.x*.6+uv.y)*2631.)*sin((uv.x-uv.y)*1795.);
   col+=.016*grain+.011*thread*smoothstep(4.,15.,zoom)*a;
   gl_FragColor=vec4(col,1.);
 }
`
function init(){
 renderer=new T.WebGLRenderer({canvas:surface,alpha:false,antialias:false,powerPreference:'high-performance'})
 view=optics(renderer)
 cam=new T.Camera();studio=new T.Scene()
 const vec=()=>U(new T.Vector2())
 uni={real:U(0),ratio:U(1),person:U(null),previous:U(null),frame:vec(),origin:vec(),focus:vec(),pin:vec(),pinsize:U(.023),height:U(1),tint:U(new T.Vector3()),clock:U(0),zoom:U(1),wipe:U(1),phone:U(0),open:U(0)}
 let field=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:uni,depthTest:false,depthWrite:false,vertexShader:vertex,fragmentShader:silk}))
 field.frustumCulled=false;studio.add(field)
}
function loadFigure(){
 actor=createPortrait(canvas, surface, () => {
   if(ready&&!stationary){
     const q=prior.getContext('2d')
     q.clearRect(0,0,prior.width,prior.height);q.drawImage(canvas,0,0)
     foldTex.needsUpdate=true;foldStart=tick
   }
 })
 portrait=texCanvas(canvas)
 prior=document.createElement('canvas');prior.width=canvas.width;prior.height=canvas.height
 foldTex=texCanvas(prior)
 surface.dataset.actor='baked'
}
function film(a,mobile,dt){
 const f=wardrobes[k],reveal=stationary?1:S(.734,.997,phase)
 actor.select(f)
 ready=actor.draw(tick,stationary,f.role)
 if(ready&&actor.changed)portrait.needsUpdate=true
 $('unfold').disabled=false
 panel.setAttribute('aria-busy',String(actor.pending))
 uni.real.value=+ready
 uni.person.value=ready?portrait:stills[k]
 uni.ratio.value=(stills[k].image.naturalWidth/stills[k].image.naturalHeight||.4)/.445
 uni.previous.value=foldTex||stills[k]
 uni.wipe.value=S(0,.47,tick-foldStart)
 const open=uni.open.value=mix(uni.open.value,expanded?1:0,stationary?1:1-Math.exp(-dt*11))
 const size=mobile?Math.min(a*1.471,.72)-.097*open:Math.min(a*.749,.99)
 const x=mobile?0:a*(.166+.067*(1.-S(1.29,1.73,a))),y=mobile?.438-size*.5:-.501+size*.5
 const [px0,py0]=ready?anchors2D[f.outfit]:[[0,-.061],[.064,.09],[.002,-.099],[.005,-.22]][k]
 const px=x+size*px0,py=y+size*py0
 const zoom=1+(mobile?2.83:4.4)*Math.pow(1.-reveal,2.)
 const pan=(1.-1./zoom)/(1.-1./(mobile?3.83:5.4))
 uni.frame.value.set(a,1);uni.focus.value.set(px*pan,py*pan)
 uni.origin.value.set(x,y);uni.pin.value.set(px,py);uni.height.value=size;uni.pinsize.value=size
 uni.tint.value.set(...pigments[k]);uni.clock.value=tick;uni.zoom.value=zoom;uni.phone.value=+mobile
 renderer.render(studio,cam)
}
function draw(n,now,prime=false){
 if(!prime&&n>.06&&n<=2.74)prepareStills()
 const dt=Math.min(.1,Math.max(.001,(now-last)/1000));last=now
 if(flight){
  const t=flight
  if(!t.at)t.at=now
  const fraction=clamp((now-t.at)/t.duration)
  n=mix(t.from,t.to,fraction);seekHost({top:n*unit,behavior:'instant'})
  if(fraction===1){flight=null;hint(-1)}
 }
 if(n<.30||n>2.74){
  snapAt=0
  if(wasVisible){
    root.hidden=true;main.classList.remove('inJewels','inStudio')
    main.style.removeProperty('--brand');wasVisible=false;hint(-1)
  }
  return
 }
 if(!attempted){
  attempted=true;init()
  loadFigure()
 }
 root.hidden=false;wasVisible=true
 const W=innerWidth,H=innerHeight,a=W/H,mobile=a<=1.05
 // Reserve the larger render buffer for the portrait. The prism needs a
 // smaller one for smooth motion. Switch at its brightest frame.
 const budget=n>=1.634?6080000:2540000
 const scale=Math.min(Math.max(1,devicePixelRatio),2.75,Math.sqrt(budget/(W*H)))
 if(W!==oldW||H!==oldH||scale!==oldScale){
  renderer.setDrawingBufferSize(W,H,scale)
  oldW=W;oldH=H;oldScale=scale
 }
 const entry=S(.46,.84,n),fade=1-S(2.68,2.74,n)
 root.style.opacity=entry*fade
 root.style.pointerEvents=n>.49&&n<2.5?'auto':'none'
 main.classList.toggle('inJewels',n>=.5&&n<2.74)
 tick+=stationary?0:dt
 pointer.x=mix(pointer.x,stationary?0:pointer.dx,1.-Math.exp(-dt*6))
 pointer.y=mix(pointer.y,stationary?0:pointer.dy,1.-Math.exp(-dt*6))
 const prev=phase
 if(n!==snapFrom){direction=Math.sign(n-snapFrom);snapFrom=n;snapAt=now+660}
 if(!stationary&&!scrubbing&&!flight&&snapAt&&now>snapAt&&n>1.076&&n<1.905){
   const target=direction>=0?2:1
   flight={at:now,from:n,to:target,duration:Math.max(260,Math.abs(target-n)*(target===1?1220:2150))}
   snapAt=0
 }
 if(!flight&&prev===0&&n>1.068&&hover!==-1){k=hover;fit()}
 phase=stationary?+(n>1.49):clamp((n-1.068)/.85)
 if(phase>.01)actor.select(wardrobes[k])
 if(phase<=.02&&prev>.02)toggle(false)
 const selecting=phase<.052&&n>.56&&!flight,viewing=phase>.974&&n<2.45&&!flight
 picker.inert=!selecting;panel.inert=!viewing
 picker.style.opacity=(1-S(.01,.117,phase))*S(.48,.91,n)
 const show=S(.90,1.,phase)
 panel.style.opacity=show*(1-S(2.13,2.43,n))
 panel.style.translate='0 '+((1-show)*15)+'px'
 if(fromClick&&(viewing||selecting)){
   (viewing?$('chosen'):hits[k]).focus({preventScroll:true});fromClick=false
 }
 main.classList.toggle('inStudio',phase>.19)
 const brand=((1.-S(.065,.154,phase))+S(.88,.995,phase))*(1-S(2.12,2.4,n))
 main.style.setProperty('--brand',String(brand))
 const shot=phase>=.666
 const dissolve=shot?1-S(.666,.766,phase):0
 root.style.setProperty('--wash',dissolve)
 if(!shot){
  for(let j=0;j<4;j++){
   const selected=phase>.002||flight?k===j:hover===j
   over[j]=mix(over[j],selected?1:0,stationary?1:1-Math.exp(-dt*(selected?6:3.4)))
  }
  const layout=view.draw({W,H,k,over,now:tick,dx:pointer.x,dy:pointer.y,push:S(.013,.247,phase),alpha:S(.176,.24,phase),phase:clamp((phase-.21)/.456),enter:entry})
  if(phase<.1){
   const width=layout.gap*.985
   const height=layout.size*(layout.stack?1.03:1.15)
   for(let j=0;j<4;j++){
    const b=hits[j],pos=view.positions[j]
    b.style.left=pos.x+'px';b.style.top=pos.y+'px'
    b.style.width=width+'px';b.style.height=height+'px'
   }
  }
 }else film(a,mobile,dt)
 surface.dataset.phase=phase.toFixed(3)
 surface.dataset.choice=String(k);surface.dataset.fit=JSON.stringify(wardrobes[k])
}
function resume(delay){
 if(flight?.at)flight.at+=delay
 if(snapAt)snapAt+=delay
}
window.jewels={draw,drawStories,resume,wardrobe:()=>({...wardrobes[k]})}
