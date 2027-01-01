// Mirror transition • macro photography from just inside the stone.
// The host supplies sRGB jewel colour and normalized shot time, and handles
// the cut to the portrait. All optical layers are evaluated in a single pass.
export const crystalDive = `
float cvHash(vec2 p) {
    vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
}
float cvNoise(vec2 p) {
    vec2 q=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cvHash(q),cvHash(q+vec2(1.,0.)),f.x),
               mix(cvHash(q+vec2(0.,1.)),cvHash(q+1.),f.x),f.y);
}
float cvFall(float x) {return 1./(1.+x*x);}
float cvSpot(vec2 p) {float q=1.+dot(p,p);return 1./(q*q);}
mat2 cvRot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}

// Each coordinate is the signed distance to a different cut of the pavilion.
// Crossing a cut displaces the reflection of the light bank on the next face.
// The three outputs carry diffuse light, the reflected softbox, and its edge.
vec3 cvCut(vec2 p,float t,float blur,float skew) {
    float a=p.y+.37*p.x-.18+skew;
    float b=p.x-.29*p.y+.25-skew*.4;
    float c=.62*p.x-.83*p.y-.22+skew*.83;
    vec3 d=vec3(a,b,c);
    vec3 side=smoothstep(vec3(-blur),vec3(blur),d);
    vec2 ray=p+vec2(dot(side,vec3(.26,-.46,.21)),dot(side,vec3(-.46,.32,-.33)));
    ray.x+=.16*ray.y;
    float k=ray.y+.29*ray.x-.20*ray.x*ray.x-.24*sin(t+skew);
    float broad=cvFall(k/(.22+blur));
    float grad=.12+.68*broad+.53*side.x-.31*side.y+.19*side.z;
    float band=cvFall(k/(.041+blur))*.14/(.075+blur);
    float sheen=cvSpot((ray-vec2(.24*cos(t),-.16))/vec2(.3+blur,.1+blur));
    float rim=min(abs(a),min(abs(b),abs(c)));
    float spots=cvFall((p.x+.54*p.y-.44*cos(t))/.15);
    float line=cvFall(rim/(.003+.38*blur))*.021/(.014+blur);
    float haze=cvFall(rim/(.026+.78*blur))*.04/(.04+blur);
    return vec3(max(0.,grad),band*(.09+.59*spots)+sheen*.58,
                (.3*haze+line)*(.14+1.8*spots));
}

vec3 insideGem(vec2 uv,float aspect,float phase,vec3 tint) {
    float t=clamp(phase,0.,1.);
    vec2 q=(uv-.5)*vec2(aspect,1.)/max(1.,.63*aspect);
    float finish=smoothstep(.71,.992,t);
    float entry=1.-smoothstep(.0,.24,t);
    float dark=cvFall((t-.595)/.108);
    vec3 dye=max(vec3(.001),tint)/max(.18,max(tint.r,max(tint.g,tint.b)));
    vec3 ink=dye*dye*vec3(.9,.85,1.04)+vec3(.007,.01,.023);
    vec3 ice=mix(sqrt(dye),vec3(1.),.52);
    vec2 p=cvRot(.18-.36*t)*q;
    vec2 flow=p+vec2(.63*t,.22*t);
    float silk=cvNoise(flow*3.8)+.4*cvNoise(flow*9.5);
    vec2 warp=vec2(cvNoise(flow*2.95-7.)-.5,silk-.68);
    p+=warp*.043;
    float veil=.154*finish+.017*entry;
    // Different apparent speeds and focus planes give depth to the cut.
    vec2 back=cvRot(.53)*p*(1.72-.73*t)+vec2(.44*t-.11,.17-.46*t);
    vec3 f=cvCut(back,t*4.1,.018+.108*abs(t-.69)+veil,.09);
    vec2 middle=p*(1.24-.69*t)+vec2(.54-t*1.22,.56*t-.155);
    vec3 g=cvCut(middle,1.8+t*4.56,.006+.53*(t-.32)*(t-.32)+veil,-.11);
    vec2 front=cvRot(-.89)*p*(1.09-.78*t)+vec2(-.89+t*1.67,.53-.8*t);
    vec3 h=cvCut(front,4.2+3.68*t,.009+.89*(t-.51)*(t-.51)+veil,.032);
    float occlusion=smoothstep(-.05-veil,.05+veil,front.y-.52*front.x-.05);
    float transmission=(1.-.68*dark)*(.41+.59*occlusion);
    vec3 beam=f*.44+g*.7+h*.61;
    float depth=beam.x*.70*transmission*(.91+.17*silk);
    vec3 col=vec3(.009,.014,.032)+ink*depth*.39+dye*.27*depth*depth;
    col+=dye*(.38*beam.y+.46*beam.z)*transmission;
    col+=ice*(.38*beam.y*beam.y+.88*beam.z)*(1.-.77*dark);
    // A very near curved inclusion catches the key once as it slides past.
    float seam=middle.y-.32*middle.x-.29*middle.x*middle.x+.032*silk-.23;
    float glint=cvFall((middle.x+.4*t-.125)/.195);
    float softness=.007+.28*(t-.39)*(t-.39)+.13*finish;
    col+=ice*(.16+.84*glint)*cvFall(seam/softness)*.012/softness;
    col+=dye*cvFall(seam/(.069+softness))*.13;
    // Soft off-axis reflections of the studio lights; no radial vortex.
    vec2 flare=p-vec2(.48-1.03*t,.31-.26*t);
    vec2 bloom=p-vec2(-.46+.83*t,-.29+.62*t);
    col+=ice*(1.-.88*dark)*(.73*cvSpot(flare/vec2(.32,.18))+.38*cvSpot(bloom/vec2(.28,.35)));
    col+=ice*entry*(.14+1.62*cvSpot((q-vec2(.15,-.035))/vec2(.36,.32)));
    col*=1.-.135*min(1.,dot(q,q));
    // Gentle shoulder, then let the defocused exit light fill the field.
    col=1.-exp(-1.39*max(col,vec3(0.)));
    vec3 wash=mix(ice,vec3(1.,.989,.961),.60)+vec3(.16)*cvSpot(bloom/.67);
    col=mix(col,wash,finish*(.83+.17*finish));
    return clamp(col+(cvHash(floor(uv*vec2(1700.*aspect,1700.)))-.5)*.009,0.,1.);
}
`
