// A camera on a curved track flies past freestanding doors. The second track
// is the far side of the gallery and turns in the opposite direction.
import * as T from './three.js'
import {quadV,portalV,skyF,portalF,starV,starF,glimpseF,trailV,trailF} from './orbitLight.js'
const U=value=>({value}),V=(...p)=>new T.Vector3(...p), PI=Math.PI
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const S=(a,b,x)=>{const v=clip((x-a)/(b-a));return v*v*(3-2*v)}
const mix=(a,b,x)=>a+(b-a)*x
const targets={0:[.491,.656],6:[.50,.602],1:[.522,.498],9:[.505,.564],3:[.486,.627],15:[.5,.513]}
const pad=[9,6,0,1,3,15,8,70,44,37,2,11,52,93,101,74,96,38,102,4,19,78,55,45,89,92,17,83]
export function makeStage(el,items,ids){
 let seed=35671
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 const r=new T.WebGLRenderer({canvas:el,alpha:false,antialias:true,powerPreference:'high-performance'})
 r.autoClear=false
 const sky=new T.Scene(),scene=new T.Scene(),flat=new T.Camera(),cam=new T.PerspectiveCamera(40,1,.15,130)
 const field=new T.Group();scene.add(field)
 const common={t:U(0),u:U(0),dawn:U(V(1,.65,.34)),ink:U(V(.073,.143,.249)),gaze:U(new T.Vector2()),zoom:U(0),entry:U(1),aspect:U(1),narrow:U(0),rate:U(1)}
 const skyQuad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:common,vertexShader:quadV,fragmentShader:skyF,depthWrite:false,depthTest:false}))
 skyQuad.frustumCulled=false;sky.add(skyQuad)
 const route=new T.CatmullRomCurve3([V(-4,1.3,8),V(0,0,0),V(4.7,.47,-6),V(6.7,-.59,-13),V(3.7,.51,-20),V(-1.2,.74,-26),V(-2.6,-.24,-34),V(.3,.44,-41),V(2,0,-48)])
 let particleGeo=new T.BufferGeometry(),points=[],sizes=[]
 for(let i=0;i<6300;i++){
  points.push(rnd()*43-16,(rnd()-.5)*17,-rnd()*66+4);sizes.push(rnd(),rnd(),rnd())
 }
 particleGeo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 particleGeo.setAttribute('flavor',new T.Float32BufferAttribute(sizes,3))
 const dust=new T.Points(particleGeo,new T.ShaderMaterial({uniforms:common,vertexShader:starV,fragmentShader:starF,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 dust.renderOrder=95;scene.add(dust)
 const filmUniforms={...common,poster:U(null),pictureAR:U(.59),focal:U(new T.Vector2())}
 const vision=new T.Mesh(skyQuad.geometry,new T.ShaderMaterial({uniforms:filmUniforms,vertexShader:quadV,fragmentShader:glimpseF,transparent:true,depthWrite:false,depthTest:false}))
 vision.frustumCulled=false;vision.renderOrder=91;scene.add(vision)
 const trailGeometry=new T.BufferGeometry(),seeds=Float32Array.from({length:8900*3},rnd)
 trailGeometry.setAttribute('position',new T.BufferAttribute(new Float32Array(seeds.length),3))
 trailGeometry.setAttribute('seed',new T.BufferAttribute(seeds,3))
 const stream=new T.Points(trailGeometry,new T.ShaderMaterial({uniforms:common,vertexShader:trailV,fragmentShader:trailF,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
 stream.frustumCulled=false;stream.renderOrder=29;scene.add(stream)
 const wrap=i=>(i%ids.length+ids.length)%ids.length
 const texs=new Map(),sheet=new T.PlaneGeometry(1,1,28,1)
 function getTexture(i){
   if(texs.has(i)){
     const existing=texs.get(i);texs.delete(i);texs.set(i,existing);return existing
   }
   if(texs.size>=25){
     const first=texs.keys().next().value,old=texs.get(first)
     old.image.onload=null;old.dispose();texs.delete(first)
   }
   const im=new Image(),tex=new T.Texture(im)
   tex.anisotropy=Math.min(4,r.capabilities.getMaxAnisotropy())
   im.onload=()=>{tex.needsUpdate=true}
   im.src=items[i].src
   texs.set(i,tex);return tex
 }
 function portal(num,aux=false){
  const mat=new T.ShaderMaterial({vertexShader:portalV,fragmentShader:portalF,uniforms:{...common,focus:U(0),lightup:U(1),alpha:U(0),opening:U(0),pictureAR:U(.58),ar:U(.632),reflecting:U(0),hot:U(0),slope:common.gaze,cover:U(null)},transparent:true,depthWrite:false,side:T.DoubleSide})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(sheet,mat),mirror=new T.Mesh(sheet,new T.ShaderMaterial({vertexShader:portalV,fragmentShader:portalF,uniforms:{...mat.uniforms,reflecting:U(1)},transparent:true,depthWrite:false,side:T.DoubleSide}))
  mirror.material.forceSinglePass=true
  field.add(mesh,mirror)
  return {num,mesh,mirror,mat,aux,h:0,x:0}
 }
 const doors=Array.from({length:6},(_,j)=>portal(j))
 const side=portal(-2,true)
 const remote=Array.from({length:10},(_,j)=>portal(j,true))

 function place(o,id,x,y,z,height,ang,lean,alpha,lightness,near,hov,dt,zoom){
   const m=o.mesh,b=o.mirror,uni=o.mat.uniforms
   b.visible=m.visible=alpha>.003
   if(!m.visible)return
   const tx=getTexture(id),pic=tx.image
   o.h=mix(o.h,hov?1:0,1-Math.exp(-dt*8))
   o.id=id;o.alpha=alpha
   const ar=.628
   let ih=height*(1+.043*o.h)
   m.position.set(x,y+o.h*.052,-z)
   m.scale.set(ih*ar,ih,ih*.285);m.rotation.set(0,ang,lean,'YXZ')
   m.renderOrder=80-z
   b.visible=!o.aux&&near>.032&&zoom<.9
   b.position.copy(m.position);b.position.y-=ih*.938
   b.rotation.set(0,ang,-lean,'YXZ');b.scale.set(m.scale.x,-ih,m.scale.z);b.renderOrder=30-z
   uni.alpha.value=alpha;uni.lightup.value=lightness;uni.hot.value=o.h
   uni.ar.value=ar;uni.focus.value=near;uni.cover.value=tx;uni.opening.value=zoom
   if(pic.naturalHeight)uni.pictureAR.value=pic.naturalWidth/pic.naturalHeight
 }
 // Multiple strands follow the motion of cards; their depth is real, so the
 // film can travel behind a frame and later reappear on the other side.
 const lines=[]
 for(let j=0;j<4;j++){
  const geo=new T.BufferGeometry(),a=new Float32Array(242*3),c=new Float32Array(242*3)
  for(let i=0;i<242;i++){
   const pulse=(j===0?.84:j===1?.39:.18)*Math.pow(Math.sin(PI*i/241),.54)
   c[i*3]=pulse;c[i*3+1]=pulse*.69;c[i*3+2]=pulse*.32
  }
  geo.setAttribute('position',new T.BufferAttribute(a,3));geo.setAttribute('color',new T.BufferAttribute(c,3))
  const line=new T.Line(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.64}))
  line.frustumCulled=false;line.renderOrder=18+j;field.add(line);lines.push(line)
 }
 let lastW=0,lastH=0
 const forward=V(),target=V(),temp=V()
 function paint(s){
   const {t,n,dt,width:w,height:h,dx,dy,entry,exit,open,pick,handoff,speed,inks}=s
   const a=w/h,narrow=a<1.03,ratio=clip((1.1-a)/.38)
   if(w!==lastW||h!==lastH){
     r.setPixelRatio(Math.min(2,Math.max(1,devicePixelRatio),Math.sqrt(2400000/(w*h))))
     r.setSize(w,h,false);lastH=h;lastW=w
     cam.aspect=a;cam.updateProjectionMatrix()
   }
   const L=common;L.t.value=t;L.u.value=n;L.gaze.value.set(dx,dy);L.zoom.value=open;L.narrow.value=+narrow;L.aspect.value=a
   L.ink.value.fromArray(inks[0]);L.dawn.value.fromArray(inks[1]);L.rate.value=r.getPixelRatio()*clip(h/820,.8,1.55)
   const drift=Math.sin(n*Math.PI),travel=clip((1+n)/8,0,.986)
   route.getPoint(travel,cam.position);route.getTangent(travel,forward)
   cam.lookAt(target.copy(cam.position).add(forward))
   field.position.copy(cam.position);field.quaternion.copy(cam.quaternion)
   cam.rotateZ(.018*drift+.009*Math.sin(n*1.4)*speed)
   cam.position.add(temp.set(dx*.103,dy*.092,0).applyQuaternion(field.quaternion))
   cam.updateMatrixWorld()
   const start=narrow?.5:.617
   const D=8.2,full=.72794,filmH=full*D
   const height=filmH*(narrow?Math.min(.448,a*.976):Math.min(.705,a*.499))
   const baseY=narrow?.422:.477,baseX=start-.5
   const amp=1-open
   const closeup=targets[ids[pick]]
   vision.visible=!!closeup&&open>.21
   if(vision.visible){
     const tex=getTexture(ids[pick])
     filmUniforms.poster.value=tex
     filmUniforms.pictureAR.value=tex.image.naturalWidth/tex.image.naturalHeight||.575
     filmUniforms.focal.value.fromArray(closeup)
   }

   for(const o of doors){
     const u=Math.floor(n)+o.num-1,s=u-n,fs=Math.abs(s)
     const id=ids[wrap(u)]
     const active=pick===u,op=active?open:0
     const visible=S(-.982,-.697,s)*(1-S(2.94,3.58,s))
     const near=g(s*1.49)
     const lead=Math.min(0,s)
     const wind=Math.sin(s*.504)
     const scale=narrow?1.74:1
     const xShift=scale*((.43+.025*Math.sin(n*1.33))*wind + .175*lead-.231*lead*lead+.038*S(1.97,3.38,s))
     let z=D+4.87*s+.94*Math.sin(.97*s)
     let sy=baseY-.013*Math.sin(t*.68+u*1.91)-.026*Math.sin(.897*s)+.082*Math.sin(s*.75+n*.8)*Math.min(1,fs*.73)
     // In portrait, keep the next arch below the crescent as it rounds the bend.
     if(narrow)sy+=S(.14,.87,s)*Math.max(0,.407-sy)
     let x=baseX+xShift
     let y=(.5-sy)
     let hp=height*(1-.133*Math.min(fs,1))
     if(s<0){x+=.03*drift;y-=.123*s*s;z-=s*s*.85}
     const from=(1-entry)*near
     x=mix(x,narrow?-.236:-.225,from);y=mix(y,.014,from)
     hp*=1-.827*from
     x=mix(x,narrow?0:.176,op);y=mix(y,narrow?.218:.002,op)
     z=mix(z,D*.93,op)
     hp*=1.+op*(narrow?-.334:.072)
     if(closeup&&active&&op>.0001){
       z*=1.-.736*S(.0,.92,op)
       x=mix(x,narrow?0:.108,op)
       y=mix(y,narrow?.06:-.044,op)
     }
     let opening=1.-open*(active?0:1)
     const factor=clip(.87-.15*Math.max(0,s),.18,.88)
     let alpha=visible*(entry+from)*(active?1:1-handoff)*opening*(1-S(.1,.85,exit)*(active?0:.99))
     const ang=-.185-.54*Math.sin(s*.945)+.06*dx+.04*Math.sin(n+.1)+.67*from
     if(active&&exit>0){x*=1-exit;y*=1-exit;z*=1-.848*exit}

     place(o,id,x*z*full*a,y*z*full,z,hp,ang*(1-op)*(1-exit),-.011+.084*wind+.23*from,alpha,mix(factor,1.,near),near,false,dt,op)
   }
   const prev=Math.floor(n+.001)
   const old=wrap(prev-1)
   const sid=ids[old]
   side.num=old
   const fadeIn=S(0,.25,n-prev),fadeOut=S(.5,.99,n-prev)
   const leftZ=15.1
   place(side,sid,(-.379-.164*fadeIn)*leftZ*full*a,1.02+.22*Math.cos(t*.51),leftZ,height*.85,.54,.06,(narrow?1:0)*entry*amp*(1.-exit)*(1.-fadeOut),.7,.27,false,dt,0)
   for(const o of remote){
     const v=((o.num+n*.68)%10+10)%10,theta=v/10*Math.PI
     const z=13.3+21.4*Math.sin(theta*.75)
     const x=-.648+.837*Math.pow(v/10,.83)
     const y=.035+.156*Math.sin(theta*1.13+n*.45)+.051*Math.sin(v*.91+t*.19)
     const shade=1.-g((x+.24)*4.9)
     const strength=(.049+.37*shade)*(narrow?.19:1)
     place(o,pad[(o.num+5)%pad.length],x*z*full*a,y*z*full,z,height*.85,.26+.46*Math.cos(theta),.03*Math.cos(theta),strength*entry*S(0,.9,v)*(1-S(9,10,v))*(1-exit)*amp*(1-handoff),.46,.18,false,dt,0)
   }
   for(const [j,line] of lines.entries()){
     const points=line.geometry.attributes.position,back=j>1
     for(let i=0;i<242;i++){
       const x=i/241,xx=(x-.5)*1.4
       const z=(back?27:10.4)+9*x+1.4*Math.sin(x*6.28+n)
       const bend=Math.sin(x*5.53+n*.54+(back?2.:0)+j*.064)
       const yy=(back?.155:-.273)+(back?.21:.081)*bend+.043*xx+Math.cos(n*.63+x*9)*.016
       points.setXYZ(i,xx*a*z*full,yy*z*full,-z)
     }
     points.needsUpdate=true;line.material.opacity=(back?.095:narrow?.05:.6)*entry*(1-exit)*amp
   }
   r.clear();r.render(sky,flat);r.render(scene,cam)
 }
 function g(x){return Math.exp(-x*x)}
 return {paint}
}
