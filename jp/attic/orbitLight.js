// Original shader set for the story passage. A sky reflected in the tide,
// foil-lit archways, and the thin line that runs between them.
export const quadV=`varying vec2 v;
void main(){v=uv;gl_Position=vec4(position.xy,.99,1.);}`
export const portalV=`varying vec2 v; varying float dist;
void main(){
  v=uv; vec3 p=position;
  p.z-=.064*pow((uv.x-.5)*2.,2.);
  vec4 view=modelViewMatrix*vec4(p,1.);dist=-view.z;gl_Position=projectionMatrix*view;
}`
const hash=`
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1013,.0973));
 p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){
 mat2 a=mat2(1.61,1.22,-1.22,1.61);float v=0.,w=.5;
 for(int i=0;i<5;i++){v+=noise(p)*w;w*=.495;p=a*p+vec2(-5.3,2.7);}return v;
}
float g(float x){return exp(-x*x);}
`
export const skyF=`varying vec2 v;uniform float t,u,aspect,narrow,zoom,entry;
uniform vec2 gaze;
uniform vec3 dawn,ink;
${hash}
float scatter(vec2 p,float scale,float density){
 p*=scale;
 vec2 cell=floor(p);float a=hash(cell);
 vec2 q=fract(p)-.18-.64*vec2(hash(cell+66.),hash(cell-21.));
 return step(density,a)*g(length(q)*mix(5.,24.,hash(cell+7.)))*(.58+.39*sin(47.*a+t*1.12));
}
void main(){
 vec2 p=vec2((v.x-.5)*aspect,v.y);
 float horizon=mix(.297,.467,narrow);
 float sea=horizon-p.y;
 float wave=0.;
 if(sea>0.){
  vec2 water=vec2(p.x*1.9,1./(.015+sea)*.24);
  wave=noise(water*vec2(24.,44.)+vec2(.3*t,t*.73))-.5;
  float rip=noise(water*vec2(5.,13.)-t*.31)-.5;
  p.y=horizon+sea*.92+(wave*.084+rip*.062)*smoothstep(.0,.1,sea);
  p.x+=sea*(wave*.2+rip*.26);
 }
 vec2 q=p+vec2(u*.094,0.)+gaze*.021;
 vec2 origin=vec2(mix(.245,.08,narrow)*aspect+.032*sin(u*1.9),horizon+.062);
 float d=length((p-origin)*vec2(.76,1.15));
 float elev=p.y-horizon;
 vec3 col=mix(ink*.39,ink*1.13,g(elev*2.95));
 col+=dawn*(.14*g(d*2.5)+.42*g(elev*13.)*g((p.x-origin.x)*1.32));
 // Brushstrokes in a diagonal band of stardust.
 float arc=.78+.24*p.x+.076*sin(q.x*3.3+u*.24);
 float dust=fb(vec2(q.x*2.36-.005*t,(q.y-arc)*4.8));
 float veil=fb(q*vec2(4.28,8.4)+3.5*dust);
 float galaxy=g((p.y-arc+.14*(veil-.5))*5.24)*(.22+.78*smoothstep(.19,.87,dust));
 col+=mix(vec3(.19,.39,.69),dawn,.21)*galaxy*(.25+1.47*veil*veil);
 float wing=fb(vec2(q.x*3.+.007*t,q.y*10.-.2*dust));
 col+=dawn*smoothstep(.42,.86,wing)*g(5.7*elev)*.31;
 float pin=scatter(q-vec2(t*.001,0.),85.,.946)+scatter(q*1.13,203.,.982);
 col+=vec3(.88,.91,1.)*(pin*(.52+galaxy)+galaxy*pow(hash(floor(q*740.)),22.)*.44);
 // A hand-set astronomical ring with an illuminated crescent and a faint secondary orbit.
 vec2 m=p-vec2(mix(.293*aspect,.36*aspect,narrow)-.016*sin(u*.8),mix(.842,.772,narrow));
 float r=mix(.037,.023,narrow),l=length(m);
 float edge=length(m-vec2(.37,.19)*r);
 float body=(1.-smoothstep(r-.001,r+.001,l))*smoothstep(r*.90,r*.90+.001,edge);
 vec3 pearl=mix(dawn,vec3(1.,.956,.84),.8);
 col+=pearl*(body*(.76+noise(m*317.)*.23)+.13*g(l*8.)+.29*g((l-r)*94.)+.14*g((l-r)*350.));
 float orbit=length(m*vec2(1.,1.12));
 col+=pearl*.24*g((orbit-r*1.84)*1130.)*smoothstep(-.12,.04,m.y);
 col+=pearl*.095*g((l-r*1.39)*1300.);
 // Distant mountain islands and reflected light.
 for(int i=0;i<3;i++){
  float z=float(i);
  float h=fb(vec2(q.x*(5.+z*1.27)-u*.013*z,5.85+z*82.));
  float land=(.087-.024*z)*smoothstep(.15,.9,h)*(.54+.6*abs(p.x));
  col=mix(col,mix(.7*ink+.18*dawn,.48*ink,z*.47),(.78+.07*z)*(1.-smoothstep(land-.0014,land+.001,elev+.002*z)));
 }
 if(sea>0.){
  col*=.54-.37*smoothstep(0.,.34,sea);
  col+=dawn*g((p.x-origin.x+wave*.13)*4.)*max(0.,wave+.11)*.48;
  col+=dawn*.19*g((p.x-origin.x)*2.5)*g(sea*28.);
  col+=vec3(.10,.13,.22)*wave*smoothstep(.001,.06,sea);
 }
 col+=dawn*.15*g(elev*84.)*g((p.x-origin.x)*1.9);
 col*=1.-.46*dot(v-.5,v-.5);
 col*=mix(1.,.59,(1.-narrow)*g((v.x-.21)*3.6)*g((v.y-.49)*3.2));
 col*=mix(1.,.33,narrow*(1.-smoothstep(.13,.44,v.y)));
 col+=.014*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(col,1.);
}`
export const portalF=`varying vec2 v;varying float dist;
uniform float t,focus,lightup,alpha,opening,pictureAR,ar,reflecting,hot;
uniform vec3 dawn,ink;
uniform vec2 slope;
uniform sampler2D cover;
${hash}
float line(float d,float width,float px){return 1.-smoothstep(width,width+px,abs(d));}
void main(){
 vec2 uv=v;
 float rnoise=0.;
 if(reflecting>.5){
  rnoise=noise(vec2(v.x*21.,v.y*245.+t*1.36))-.5;
  uv.y+=rnoise*.055;
  uv.x+=rnoise*.12*pow(1.-uv.y,.58);
 }
 vec2 p=vec2((uv.x-.5)*ar,uv.y);
 float rad=ar*.465;
 float upper=length(vec2(p.x,max(0.,p.y-(.963-rad))))-rad;
 float btm=.038-p.y;
 float d=max(upper,btm);
 float aa=min(.012,max(.00067,fwidth(d)));
 float mask=1.-smoothstep(-aa,aa,d);
 float theta=atan(p.x,max(0.,p.y-(.963-rad)));
 float flare=pow(max(0.,cos(theta*1.75+t*.51+uv.y*2.)),13.);
 float outer=1.-smoothstep(.0,.029,max(0.,d));
 if(d>.021)discard;
 vec2 crop=vec2(min(1.,ar/pictureAR),min(1.,pictureAR/ar));
 vec2 tc=(uv-.5)*crop*(.967-hot*.033-.059*opening)+.5+slope*vec2(-.009,.006)*focus;
 vec3 movie=texture2D(cover,tc).rgb;
 float edgeGlint=.5+.5*cos(21.*uv.y+13.*p.x+t*.31);
 vec3 metal=mix(vec3(.52,.30,.14),vec3(1.,.91,.68),.4+.41*edgeGlint+.31*flare);
 vec3 gold=mix(vec3(1.,.91,.75),dawn,.21);
 float vignette=1.-.35*pow(clamp(length((uv-.5)*vec2(1.64,1.44)),0.,1.),3.);
 vec3 c=movie*vignette*(.76+focus*.3+hot*.065);
 c+=dawn*(.16*g((uv.y-.065)*13.)+.17*g((uv.y-.88)*13.))*focus;
 c=mix(c,vec3(.09,.064,.07),smoothstep(-.009-aa,-.009,d));
 c=mix(c,metal,line(d+.004,.003,aa));
 c+=gold*(line(d+.014,.00041,aa)*.62+.42*line(d+.0012,.00054,aa)+.58*line(d+.008,.00065,aa));
 c+=metal*.10*g((d+.02)*41.);
 float ray=g((p.x-p.y*.16+.08+.4*cos(t*.42))*34.);
 c+=vec3(.94,.88,.69)*(line(d+.004,.004,aa)*.81+.045)*ray*focus;
 if(p.y>.963-rad){
   float tick=abs(fract(theta*15.28+.5)-.5);
   c+=gold*(1.-smoothstep(.038,.125,tick))*line(d+.020,.0036,aa)*.62*focus;
 }
 vec2 crest=vec2(abs(p.x),abs(p.y-.926));
 float jewel=crest.x+.54*crest.y;
 c+=gold*focus*(line(jewel-.012,.0008,aa)+.85*line(jewel,.005,aa));
 c=mix(ink*.6,c,lightup);
 float rim=line(d-.005,.00043,aa)*(.27+.45*flare)+line(d-.011,.00035,aa)*.26;
 float halo=outer*(.17+flare*.24);
 c=mix(gold,c,mask);
 float a=mix((rim+halo)*(.28+.68*focus),1.,mask)*alpha;
 if(reflecting>.5){a*=.52*pow(1.-smoothstep(.026,.41,v.y),2.5)*(.67+rnoise*.47);}
 gl_FragColor=vec4(c,a);
}`
export const starV=`attribute vec3 flavor;uniform float t,rate;varying vec3 info;
void main(){
 vec3 p=position;
 p.y+=sin(flavor.x*101.+t*.42)*.079;p.x+=.074*sin(t*.43+flavor.z*39.);
 vec4 eye=modelViewMatrix*vec4(p,1.);float z=-eye.z;
 info=vec3(flavor.x,smoothstep(.21,2.1,z)*(1.-smoothstep(24.,59.,z)),.66+.33*cos(flavor.y*58.+t*1.41));
 gl_Position=projectionMatrix*eye;
 gl_PointSize=min(91.,max(1.2,rate*(1.6+40.*pow(flavor.z,8.))/max(1.,z*.22)));
}`
export const starF=`varying vec3 info;uniform vec3 dawn;
void main(){
 vec2 p=abs(gl_PointCoord-.5)*2.;float l=length(p);
 float a=exp(-l*22.)+exp(-l*6.)*.29+max(0.,1.-l)*exp(-min(p.x,p.y)*43.)*.86;
 gl_FragColor=vec4(mix(dawn,vec3(1.,.98,.89),info.x),a*info.y*info.z);
}`
// Cover artwork is sampled intact. During a chapter cut the camera goes
// through the small arch and the artwork extends all the way to the horizon.
export const glimpseF=`varying vec2 v;uniform float zoom,aspect,narrow,t,pictureAR;
uniform vec2 gaze,focal;uniform vec3 ink,dawn;uniform sampler2D poster;
${hash}
void main(){
 float a=smoothstep(.21,.81,zoom);
 float w=mix(clamp(.957/aspect,.458,.94),max(1.01,pictureAR*.67/aspect),narrow);
 float h=aspect*w/pictureAR;
 vec2 mid=mix(vec2(.725,.575),vec2(.5,.719),narrow);
 vec2 q=(v-mid)/vec2(w,h);
 q*=(.949+.12*a);
 q+=focal+gaze*vec2(-.016,.009);
 vec2 tc=clamp(q,vec2(.002),vec2(.998));
 vec3 c=texture2D(poster,tc).rgb;
 vec3 wash=texture2D(poster,vec2(.16+.66*v.x,.18+.65*v.y),6.).rgb;
 float ed=smoothstep(.00,.19,q.x)*(1.-smoothstep(.84,.999,q.x));
 float blend=smoothstep(.32,.641,v.x);
 float bound=smoothstep(.00,.18,q.y)*(1.-smoothstep(.91,1.,q.y));
 float vis=mix(ed*blend*bound,smoothstep(.374,.64,v.y)*bound,narrow);
 vec3 tint=wash*.25+ink*.31;
 tint=mix(tint,tint*.54,narrow*(1.-smoothstep(.25,.57,v.y)));
 c=mix(tint,c,vis);
 c+=dawn*(.088*g((v.x-.53)*12.)*g((v.y-.53)*2.35))*(1.-narrow);
 c*=.70+.3*smoothstep(.014,.163,1.-v.y);
 c*=1.-.2*dot(v-.5,v-.5);
 c+=.012*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(c,a);
}`
export const trailV=`
attribute vec3 seed;
uniform float t,u,aspect,narrow,rate;
varying vec2 shine;
void main(){
 float x=fract(seed.x+.01*t+.037*u);
 float bend=sin(x*5.53+u*.54+.021);
 float xx=(x-.5)*1.4;
 float w=seed.z;float spread=(w-.5)*(.010+.071*seed.y*seed.y);
 float yy=-.273+.081*bend+.043*xx+.016*cos(u*.63+x*9.)+spread;
 yy+=.002*sin(t*1.32+seed.y*13.);
 yy=mix(yy,yy*.42-.047,narrow);
 gl_Position=vec4(xx*2.,yy*2.,.97,1.);
 gl_PointSize=rate*mix(1.2,6.8,pow(1.-w,11.));
 shine=vec2((.44+.52*pow(cos(seed.y*138.+1.46*t),2.))*(.78-.38*seed.y),sin(x*3.14159));
}`
export const trailF=`
varying vec2 shine;uniform float zoom,entry,narrow;
void main(){
 float d=length(gl_PointCoord-.5);
 float light=(.69-.34*narrow)*(1.-smoothstep(.04,.51,d))*shine.x*shine.y*(1.-zoom)*entry;
 gl_FragColor=vec4(1.,.785,.51,light);
}`
