import * as T from './three.js'
import {crystalDive} from './crystalDive.js'
export const pigments=[[.303,.558,1.],[1.,.472,.078],[.68,.322,1.],[.094,.871,.616]]
const U=value=>({value})
export const vertex='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,.998,1.);}'
export const light=`
float sq(float x){return x*x;}
float h2(vec2 p){vec3 x=fract(p.xyx*vec3(.1031,.103,.0973));x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
float bell(vec2 p){return exp(-dot(p,p));}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);
}
float fbm(vec2 p){return .51*noise2(p)+.26*noise2(p*2.12+11.)+.14*noise2(p*4.64-17.)+.07*noise2(p*9.25+12.);}
float stars(vec2 p,float size,float density,float t){
 vec2 n=floor(p);float id=h2(n);vec2 uv=fract(p)-.18-.64*vec2(h2(n+34.1),h2(n-13.));
 float flick=.57+.43*sin(45.*id+t*(.6+id));
 float r=(.43+id*id)*size;
 return smoothstep(1.-density,1.,id)*(.23+.91*flick)*(bell(uv/r)+.104*bell(uv/(r*3.)));
}
float glint(vec2 d,float sz){
 d/=sz;float r=dot(d,d);
 return bell(d*9.)+ .68*exp(-sqrt(abs(d.x*d.y))*13.-sqrt(r)*2.6)+.17*exp(-r*2.)+.22*bell(d*vec2(.29,34.));
}
`
const entrance=light+crystalDive+`
varying vec2 v;uniform float time,aspect,zoom,alpha,phase,strength;
uniform sampler2D art;uniform vec2 pan,gaze;
uniform vec4 coords[4];uniform vec3 pigments[4];uniform vec2 atlas[4];
uniform vec3 ink;
void main(){
 vec2 screen=(v-.5)*vec2(aspect,1.),p=screen/zoom+pan;
 float t=time;
 vec3 color=vec3(0.);
 if(alpha<.9999){
   vec2 field=p+gaze*.009;
   float fog=fbm(2.9*field+vec2(-t*.019,t*.008));
   float stripe=field.y+.42*field.x-.14+.075*fog+.016*sin(time*.29);
   float key=.5*exp(-sq((stripe-.35)/.16))+.4*exp(-sq((stripe+.61)/.23))+.29*exp(-sq(stripe/.21));
   color=vec3(.006,.012,.035)+vec3(.05,.083,.145)*(.28*fog+key*.73+bell(field*vec2(.99,2.4))*.16);
   color*=.93-.28*min(1.,dot(screen,screen));
   color+=vec3(.61,.73,1.)*(.38*stars(field*23.8,.020,.33,t)+.32*stars(field*46.5-t*.042,.025,.27,t*.74)+.095*stars(field*97.+gaze*.24,.048,.58,t*.54));
   float other=0.;
   for(int i=0;i<4;i++){
    vec4 obj=coords[i];
    vec2 q=(p-obj.xy)/obj.z;
    float k=obj.w;vec3 c=pigments[i];
    float r=length(q*vec2(1.14,.94));
    if(r>1.7)continue;
    float e=float(i),u=t*.55+e*2.;
    float focus=1.-strength*.36*(1.-k);
    vec2 a=q+vec2(.03*sin(u),.05*cos(u));
    vec3 bright=c*.72+.28;
    vec3 aura=c*.144*bell(q*vec2(3.31,2.63))+c*.042*bell(q*1.9);
    if(k>.002){
     vec2 w=a+vec2(fbm(4.51*a+e+t*.074),fbm(a*5.41+vec2(9.52,t*.039)))*.195-.098;
     float texture0=fbm(w*8.61+.127*t)+.27*fbm(w*27.-.142*t)+.132*noise2(w*75.);
     float l=length(w*vec2(1.08,.85))+.21*(.73-texture0);
     float rim=mix(.23,.595,pow(k,.71));
     float pool=(1.-smoothstep(.17*rim,1.24*rim,l));
     float shore=exp(-sq((l-.86*rim)/.102));
     aura+=k*c*(.43*pool*texture0+.083*shore*texture0+.083*bell(w*1.3));
     aura+=k*bright*(.088*pool+stars(w*47.+vec2(0.,-.64*t),.08,.58,t)*.44*pool);
    }
    float cloud=.52*stars(q*29.+vec2(.067*t,-.22*t),.044,.49,1.12*t)+.29*stars(q*74.-t*.18,.046,.57,t*.83);
    aura+=bright*(1.14+k)*cloud*bell(q*2.35);
    vec2 drift=vec2(.337+.035*cos(u),.135+.101*sin(u));
    float star=glint(q-drift,.064+.062*k)*(.69+.21*cos(2.71*u));
    star+=glint(q+drift.yx+vec2(.129,-.125),.048+.028*k)*(.46-.29*sin(2.9*u));
    star+=glint(q+vec2(.138-.029*sin(u),-.301+.035*cos(u)),.033+.035*k)*(.45+.28*sin(u));
    aura+=bright*star*(.81+.84*k);
    color+=aura*focus;
    if(max(abs(q.x),abs(q.y))<.499){
     vec2 uv=atlas[i]+q*.5;
     vec3 sprite=texture2D(art,uv).rgb;
     vec2 box=min(fract(uv*2.),1.-fract(uv*2.));
     sprite*=smoothstep(.008,.045,min(box.x,box.y));
     float matte=1.-smoothstep(.448,.50,max(abs(q.x),abs(q.y)));
     sprite=max(sprite-.008,vec3(0.))*matte;
     vec2 core=q-vec2(0.,.074);
     float pulse=.68+.16*sin(u*3.15)+.16*cos(u*1.49);
     vec3 starCore=bright*glint(core,(.073+.074*k)*pulse)*(.44+.43*k);
     float strong=max(sprite.r,max(sprite.g,sprite.b));
     vec3 madeOfLight=sprite*(.966+.025*k);
     madeOfLight*=mix(vec3(1.),c*.51+.61,.14+.19*k);
     color=color*(1.-smoothstep(.10,.895,strong)*.87)+focus*madeOfLight+starCore*.75;
    }
   }
   color+=.013*(h2(gl_FragCoord.xy)-.5);
 }
 if(alpha>.0001){
  vec3 inner=insideGem(v,aspect,phase,ink);
  vec2 dust=screen*(1.32-phase*.84);
  inner+=stars(dust*41.+17.,.035+.05*phase,.52,t)*(.2+ink*.51)*(.22+.78*sin(phase*3.14));
  color=mix(color,inner,alpha);
 }
 gl_FragColor=vec4(color,1.);
}`
export function optics(renderer){
 const scene=new T.Scene(),camera=new T.Camera()
 const image=window.frameElement?.soulArt || new Image()
 const atlas=new T.Texture(image)
 if(image.complete && image.naturalWidth)atlas.needsUpdate=true
 else image.addEventListener('load',()=>{atlas.needsUpdate=true},{once:true})
 if(!image.src)image.src='soulArt.png'
 const u={time:U(0),aspect:U(1),alpha:U(0),strength:U(0),phase:U(0),zoom:U(1),pan:U(new T.Vector2()),gaze:U(new T.Vector2()),ink:U(new T.Vector3()),
   art:U(atlas),coords:U(pigments.map(()=>new T.Vector4())),pigments:U(pigments.map(c=>new T.Vector3(...c))),
   atlas:U([[.271,.754],[.747,.75],[.289,.268],[.735,.255]].map(x=>new T.Vector2(...x)))}
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:entrance,depthTest:false}))
 plane.frustumCulled=false;scene.add(plane)
 const positions=pigments.map(()=>new T.Vector2)
 return {positions,draw({W,H,k,over,now,dx,dy,push,alpha,phase,enter}){
  const a=W/H,stack=a<.95,gap=stack?Math.min(a*.421,.326):Math.min(a*.187,.382)
  const size=stack?Math.min(gap*1.12,.256):Math.min(gap*1.09,.328)
  u.time.value=now;u.aspect.value=a;u.gaze.value.set(dx,dy)
  u.strength.value=Math.max(...over)
  for(let i=0;i<4;i++){
   let t=.75*now+i*2.32,lit=over[i]
   const x=gap*(stack?i%2-.5:i-1.5)*(1+(1-enter)*.18)+dx*size*.039+Math.cos(t*.751)*.008*size
   const y=(stack?(i<2?.238:-.036):.079)+size*(lit*.049+.021*Math.sin(t)+dy*.026)
   u.coords.value[i].set(x,y,size*(1.+.086*lit),lit)
   positions[i].set(W*.5+gap*(stack?i%2-.5:i-1.5)*H,H*(.5-(stack?(i<2?.238:-.036):.079)))
  }
  const q=u.coords.value[k]
  u.zoom.value=1+push*.935+(4.15/size)*Math.pow(push,4.4)
  const cut=1.-Math.pow(1.-push,3.25)
  u.pan.value.set(cut*q.x,cut*(q.y+q.z*.074))
  u.alpha.value=alpha;u.phase.value=phase;u.ink.value.set(...pigments[k])
  renderer.render(scene,camera)
  return {size:size*H,gap:gap*H,stack}
 }}
}
