// All GLSL for Hob's Ring. Marks are anchored to the world or the canvas, never to the frame count.
export const common = /* glsl */`
precision highp float; precision highp sampler3D;
uniform vec3 uCam, uFire, uRoof, uGlow; uniform vec2 uFireDir;
uniform float uHour, uFlare, uGale, uSun, uPuff; uniform vec2 uLean; uniform vec4 uDrops;
uniform sampler3D uNoise;
const float PI = 3.14159265;
const vec3 FIRE = vec3(1.0, .37, .085);
float h21(vec2 p){ p = fract(p*vec2(.1031,.1130)+.17); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.y*7.13); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float f2(vec2 p){ return .5*n2(p)+.3*n2(p*2.13+7.)+.2*n2(p*4.7+3.); }
float n2w(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);            // wraps every 256 cells
  return mix(mix(h21(mod(i,256.)),h21(mod(i+vec2(1,0),256.)),f.x),mix(h21(mod(i+vec2(0,1),256.)),h21(mod(i+vec2(1,1),256.)),f.x),f.y); }
float ahead(float k){ return mod(k-uHour+6.,12.)-6.; }           // chambers ahead of the fire
float heat(float d){ return d>0. ? exp(-d*d*7.) : exp(d*.85); } // sharp in front, long cooling tail
`

export const geoVert = /* glsl */`
attribute vec3 tint; attribute float idx;
varying vec3 vP, vN, vTint; varying float vIdx; varying vec3 vL;
uniform vec3 uSway;
void main(){ vec4 w = modelMatrix*vec4(position,1.);
#if MAT==7
  w.x+=idx*(uSway.x+uSway.y*sin(uSway.z+position.x*1.7+position.y*.6));
#endif
  vP=w.xyz; vL=position; vN=mat3(modelMatrix)*normal; vTint=tint; vIdx=idx;
  gl_Position = projectionMatrix*viewMatrix*w; }`

export const geoFrag = common + /* glsl */`
uniform vec4 uPosts[24]; uniform vec4 uLan[10];
uniform sampler2D uBands; uniform float uLaid, uKiln[12]; uniform vec3 uHole;
varying vec3 vP, vN, vTint, vL; varying float vIdx;

float posts(vec3 p){
  float s=1.; vec2 a=p.xz, ab=uFire.xz-a; float l2=dot(ab,ab);
  for(int i=0;i<24;i++){ vec4 q=uPosts[i]; if(q.w<=0.) continue;
    vec2 d=q.xy-a; if(dot(d,d)<q.z*q.z*1.7) continue;
    float t=clamp(dot(d,ab)/l2,0.,1.); float dist=length(a+t*ab-q.xy); float y=mix(p.y,uFire.y,t);
    float soft=.12+.5*t*q.z+.25*(1.-t);
    s*=mix(1.,smoothstep(q.z*.75,q.z*.75+soft+.25,dist), smoothstep(q.w+.5,q.w-.4,y)*.92); }
  return s; }

vec3 light(vec3 p, vec3 n){
  vec3 L=uFire-p; float d2=dot(L,L); vec3 l=L/sqrt(d2);
  float front=smoothstep(-.12,.4,dot(normalize(p.xz-uFire.xz+uFireDir*1.5),uFireDir));
  float I=(.45+.75*uFlare)*150./(d2+22.);
  vec3 c=FIRE*I*max(dot(n,l)*.88+.12,0.)*front*posts(p);
  L=uGlow-p; d2=dot(L,L); l=L/sqrt(d2);
  float wrap=max(dot(n,l)*.72+.28,0.);
  c+=FIRE*vec3(1.,1.1,1.25)*(.5+.6*uFlare)*560./(d2+1500.)*wrap*.80;
  c+=mix(vec3(.006,.007,.012),vec3(.019,.027,.046),n.y*.5+.5)*(1.+uSun*5.);
  for(int i=0;i<10;i++){ if(uLan[i].w<=0.) continue; vec3 q=uLan[i].xyz-p; float e=dot(q,q);
    c+=vec3(1.,.55,.2)*uLan[i].w*.8/(e+1.2)*max(dot(n,q/sqrt(e))*.6+.4,0.); }
  return c; }

vec3 brick(vec2 uv, vec2 size, vec3 base){       // big painted courses, not literal ones
  float row=floor(uv.y/size.y); vec2 q=vec2(uv.x/size.x+.5*mod(row,2.),uv.y/size.y); vec2 f=fract(q); float r=h21(floor(q)+3.);
  float m=smoothstep(.0,.13,f.y)*smoothstep(.0,.06,f.x);
  return base*(.62+.62*r)*mix(.55,1.,m)*mix(vec3(1),vec3(1.12,.95,.85),h21(floor(q)+9.)); }

void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 p=vP, col=vec3(.2), emit=vec3(0.); float dist=length(p-uCam);
#if MAT==0  // fen, yard and pit
  float r=length(p.xz), wear=smoothstep(70.,24.,r);
  float g=f2(p.xz*.35), g2=f2(p.xz*vec2(.9,2.2)+4.);
  vec3 fen=mix(vec3(.075,.078,.045),vec3(.13,.115,.06),g)*(.7+.6*g2);
  vec3 yard=mix(vec3(.24,.165,.11),vec3(.40,.28,.185),g)*(.65+.7*g2);
  float a=atan(p.x,-p.z);
  float ruts=smoothstep(.35,.0,abs(fract(r*.42+.25*sin(a*3.))-.5)-.1)*smoothstep(48.,28.,r);
  yard*=1.-.32*ruts*.55; col=mix(fen,yard,wear*smoothstep(.2,.75,wear+g*.5-.15));
  float pit=smoothstep(-.3,-1.2,p.y);
  col=mix(col,mix(vec3(.26,.15,.095),vec3(.16,.10,.075),fract(p.y*.8+.2*g))*(.6+.7*g2),pit);
  float dyke=0.;                                  // long drains running out over the fen
  float west=smoothstep(-25.,-80.,p.x); float w=p.x*.96+p.z*.22+6.*sin(p.z*.011); float dd=abs(fract(w/64.+.5)-.5)*64.;
  dyke=smoothstep(1.0,.4,dd)*smoothstep(75.,120.,r);
  float xd=abs(fract((p.z*1.0-p.x*.16+9.*sin(p.x*.013))/88.+.5)-.5)*88.; dyke=max(dyke,smoothstep(1.3,.6,xd)*smoothstep(75.,120.,r));
  dyke*=west; n=normalize(n+.35*vec3(g2-.5,0.,g-.5));
  emit=dyke*mix(vec3(.016,.023,.038),vec3(.12,.045,.016),smoothstep(90.,0.,abs(p.x+22.))*.6)*(1.+uSun*4.)*(.6+.8*g);
  col*=1.-dyke*.9;
#elif MAT==1  // kiln wall
  float h=atan(p.x,-p.z)/(2.*PI)*12., k=floor(h+.5), x=(h-k)*(2.*PI/12.)*22.;
  col=brick(vec2(h*11.5,p.y),vec2(1.15,.42),vec3(.29,.125,.075));
  col*=.6+.65*f2(vec2(h*3.,p.y*.35));
  col*=mix(.45,1.,smoothstep(.0,1.8,p.y))*.8;
  float ds=p.y<2.9?abs(x)-1.75:length(vec2(x,p.y-2.9))-1.75;
  float ring=smoothstep(.75,.62,ds)*step(0.,ds);
  float vous=p.y<2.9?fract(p.y*1.5):fract(atan(p.y-2.9,x)*4.2);
  col=mix(col,vec3(.40,.20,.12)*(.55+.6*smoothstep(0.,.2,vous)),ring*.85);
  float d=ahead(k), H=heat(d)*(1.+.9*uGale);
  if(ds<0.&&p.y>.12){
    if(abs(d)>4.4){ col=vec3(.012,.009,.008); emit=vec3(.10,.045,.014)*smoothstep(1.2,-1.,ds+1.)*smoothstep(4.,1.,p.y); }
    else { // bricked up, burning through its joints
      vec2 q=vec2(x/.62+.5*mod(floor(p.y/.40),2.),p.y/.40); vec2 f=abs(fract(q)-.5); float j=smoothstep(.36,.5,max(f.x*1.0,f.y));
      float core=smoothstep(.1,-1.6,ds)*smoothstep(-.5,2.6,p.y);
      float v=.55+.75*h21(floor(q)+k);
      col=vec3(.11,.055,.04);
      float top=smoothstep(-.75,-.1,ds)*step(2.9,p.y);
      emit=vec3(1.,.33*(.35+.75*H),.06*H)*H*(3.2*core*v+5.*j+7.*top)*(.55+.65*uFlare); }
  }
  float burnt=uKiln[int(mod(k+12.,12.))]>.5&&uKiln[int(mod(k+12.,12.))]<1.5?1.:0.;
  float sc=burnt*smoothstep(2.6+1.6*n2(vec2(h*30.,p.y*1.3)),.0,length(vec2(x*.95,max(0.,3.4-p.y)*1.4))-1.2)*step(0.,ds); col=mix(col,vec3(.020,.015,.022),sc*.93);
  float leak=H*exp(-max(ds,0.)*1.15); emit+=FIRE*leak*.42*(.5+.7*uFlare)*step(0.,ds);
  col*=1.-.55*smoothstep(1.4,0.,ds)*step(0.,ds)*smoothstep(3.,6.,p.y); // soot above each door
#elif MAT==2  // kiln roof with its feed holes
  float h=atan(p.x,-p.z)/(2.*PI)*12., r=length(p.xz);
  col=vec3(.16,.115,.085)*(.55+.8*f2(p.xz*.8)); col=mix(col,brick(vec2(h*9.,r),vec2(1.4,.8),vec3(.19,.115,.08)),.5);
  float seam=abs(fract(h)-.5); col*=mix(.45,1.,smoothstep(.485,.46,seam));
  float rows=floor(h*5.+.5)/5.; float dx=(h-rows)*(2.*PI/12.)*r; float rr=clamp(floor((r-9.5)/2.6+.5),0.,4.)*2.6+9.5;
  float ho=length(vec2(dx,r-rr)); float H=heat(ahead(rows)*1.35);
  float lid=smoothstep(.62,.5,ho); col=mix(col,vec3(.05),lid*.8);
  emit=vec3(1.,.36*(.4+.6*H),.07*H)*(smoothstep(.55,.2,ho)*6.+.55*exp(-ho*1.6))*H*(.35+uFlare);
  float oh=length(p.xz-uHole.xy); emit+=vec3(1.,.42,.10)*uHole.z*(7.*smoothstep(.95,.5,oh)+1.1*exp(-oh*.9));
  col*=mix(.35,1.,smoothstep(3.4,7.5,r));
#elif MAT==3  // chimney
  float a=atan(p.x,-p.z); col=brick(vec2(a*2.6,p.y),vec2(.9,.5),vec3(.25,.12,.08))*mix(.95,.10,smoothstep(9.,30.,p.y));
  float hoop=smoothstep(.16,.1,abs(mod(p.y,5.2)-2.6)); col=mix(col,vec3(.035),hoop*.8);
#elif MAT==4  // viaduct: 24 bands to an arch, one for every hour
  float band=floor(p.y/30.*24.), no=vIdx*24.+band; float jag=.5*h21(vec2(floor(vL.x*1.3+vL.z),vIdx));
  if(p.y>max(0.,(uLaid-vIdx*24.))*30./24.-jag*step(uLaid,vIdx*24.+24.)) discard;
  float q=texture2D(uBands,vec2((band+.5)/24.,(vIdx+.5)/48.)).r*255.;
  float along=vL.x+vL.z*.8; vec3 red=vec3(.62,.225,.115)*(.8+.35*h21(vec2(no,2.)));
  vec3 b=q>1.5?vec3(.74,.47,.30):red; bool dark=q>.5&&q<1.5;
  // overburnt brick: purple-black and glassy. Its ends are toothed into the arch on either side.
  float cell=h21(vec2(floor(along/1.3+.5*mod(floor(p.y/.625),2.)),floor(p.y/.625))+vIdx*3.1);
  float ends=min(-vTint.x,8.8+vTint.x), tooth=1.5*h21(vec2(floor(p.y/.625),vIdx+5.));
  if(dark) b=ends<tooth&&band>10.5?red*.8:cell>.76?vec3(.150,.105,.135):cell<.07?red*.40:mix(vec3(.020,.014,.024),vec3(.050,.030,.042),cell);
  col=brick(vec2(along,p.y),vec2(1.3,.625),b); float e=fract(p.y/30.*24.); col*=mix(.6,1.,smoothstep(0.,.14,e));
  col*=.75+.4*f2(vec2(along*.3+vIdx,p.y*.2));
#elif MAT==5  // sheds, stacks, timber
  if(vTint.x>1.5) emit=vTint*.55;
  col=min(vTint,vec3(1.))*(.6+.75*f2(vec2(p.x+p.z,p.y*2.5)*.9))*mix(.75,1.,step(.25,fract(p.y*1.6)));
#elif MAT==6  // people and tools
  col=vTint*.16;
#elif MAT==7  // foreground lip, almost black
  col=vTint*vec3(.045,.036,.028)*(.5+f2(p.xy*1.7));
#endif
#if MAT==8  // pond, resolved in the water pass
  gl_FragColor=vec4(p.x,p.z,0.,-dist); return;
#endif
#if MAT==4
  col*=3.1*vTint.y;
#endif
  vec3 c=col*light(p,n)+emit;
  gl_FragColor=vec4(c,dist);
}`

export const quadVert = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`

const ray = /* glsl */`
uniform vec3 uRight, uUp, uFwd; varying vec2 vUv;
vec3 rayAt(vec2 uv){ vec2 s=uv*2.-1.; return normalize(uFwd+uRight*s.x+uUp*s.y); }`

export const smokeFrag = common + ray + /* glsl */`
uniform sampler2D uGeo; uniform float uSteps, uPuffY;
uniform vec3 uOffA, uOffM, uOffE;                // how far the smoke has drifted, wrapped to the noise tile
float field(vec3 p, bool fine){
  vec4 a=texture(uNoise,(p+vec3(p.y*1.1*uGale,0.,0.))*vec3(.0125*(1.-.5*uGale),.0145,.0125)+uOffA);
  vec4 m=texture(uNoise,(p+vec3(p.y*1.1*uGale,0.,0.))*vec3(.029*(1.-.45*uGale),.029,.029)+.31+uOffM);
  float d=a.g*.30+a.r*.18+m.g*.52, c=0., soft=0.;
  vec2 wob=(vec2(m.r,a.r)-.5)*vec2(17.,15.);
  // the burning plume leaves the roof above the fire
  float s=p.y-uRoof.y;
  if(s>-1.){ float k=max(s,0.); vec2 ctr=uRoof.xz+uLean*mix(k+.010*k*k,k*k/(k+7.),uGale);
    float r=1.7+(.58*k+.012*k*k)*(1.+1.5*uGale); c=(1.-smoothstep(.12,1.,length(p.xz-ctr+wob*smoothstep(1.,14.-6.*uGale,k)*(1.+1.1*uGale))/r))*smoothstep(-1.,1.5,s)*(1.12-.10*uGale*smoothstep(2.,12.,k)); }
  // the chimney
  s=p.y-37.; if(s>-1.){ float k=max(s,0.); vec2 ctr=uLean*mix(1.05*k+.02*k*k,k*k/(k+3.),uGale); float r=1.8+.46*k*(1.+1.2*uGale);
    c=max(c,(1.-smoothstep(.2,1.,length(p.xz-ctr+wob*smoothstep(1.,12.,k))/r))*smoothstep(-1.,1.5,s)*1.05); }
  // old smoke lying over the fen behind the works
  vec3 q=(p-vec3(-26.-26.*uGale,42.-10.*uGale,-78.))/vec3(70.,22.,36.); c=max(c,(1.-smoothstep(.15,1.,length(q)))*.95);
  q=(p-vec3(-24.-34.*uGale,62.-12.*uGale,-58.))/vec3(100.,27.,44.); c=max(c,(1.-smoothstep(.1,1.,length(q)))*.95);
  q=(p-vec3(-14.-52.*uGale,46.-9.*uGale,-140.))/vec3(96.,40.,42.); c=max(c,(1.-smoothstep(.1,.90,length(q)))*(1.15-.17*uGale));
  soft=smoothstep(-40.,-75.,p.z); d=mix(d,a.g*.62+a.r*.18+m.g*.20,soft);
  if(c<=.03) return 0.;
  if(fine){ vec4 e=texture(uNoise,p*.075+.37+uOffE); d+=(e.g-.72)*mix(.22,.10,soft); }
  return clamp((c*1.05+(d-.60)*2.3-.50)*mix(2.6,1.5,soft),0.,1.); }
void main(){
  vec3 dir=rayAt(vUv); float far=abs(texture2D(uGeo,vUv).a); if(far<.5) far=400.;
  float t0=48., t1=min(far,285.); vec3 acc=vec3(0.); float T=1.;
  float dt=(285.-t0)/uSteps, j=h21(gl_FragCoord.xy+.5);
  for(float i=0.;i<uSteps;i++){
    float t=t0+(i+j)*dt; if(t>t1||T<.015) break;
    vec3 p=uCam+dir*t; if(p.y<4.||p.y>105.) continue;
    float d=field(p,true); if(d<.01) continue;
    vec3 L=uRoof+vec3(0.,3.,0.)-p; vec3 l=normalize(L); L*=vec3(1.,.92,.42); float r2=dot(L,L), r=sqrt(r2);
    float near=smoothstep(0.,11.,r); float tau=field(p+l*2.2,false)*2.6+field(p+l*6.,false)*4.5+field(p+l*12.,false)*8.;
    float I=(.42+.8*uFlare)*(1.-.38*uGale)*(1.+uPuff*exp(-pow((p.y-uRoof.y-uPuffY)/7.,2.)))*2500./(r2+430.);
    vec3 lit=(1.-.40*uGale*smoothstep(-35.,-70.,p.z))*FIRE*mix(vec3(1.,.82,.62),vec3(1.,1.04,1.05),smoothstep(.6,5.,I))*I*(exp(-tau*.30*near)*.95+.05)*mix(.60,1.12,smoothstep(.15,.95,d));
    float up=field(p+vec3(3.,6.,2.),false);
    vec3 amb=mix(vec3(.034,.037,.056),vec3(.010,.009,.013),up)*(1.+uSun*5.);
    amb+=vec3(.080,.026,.009)*exp(-r*.020)*(.6+.5*uFlare);
    float a=1.-exp(-d*dt*.24); acc+=T*a*(lit+amb); T*=1.-a; }
  gl_FragColor=vec4(acc,T); }`

export const compFrag = common + ray + /* glsl */`
uniform sampler2D uGeo, uSmoke; uniform vec2 uSmokeRes; uniform vec4 uLan[10]; uniform mat4 uVP; uniform float uPx;
vec3 sky(vec3 d){
  float e=clamp(d.y*2.6+.03,0.,1.); float right=smoothstep(-.25,.62,d.x);
  vec3 c=mix(vec3(.032,.036,.052),vec3(.008,.013,.030),pow(e,.55));
  c=mix(c,mix(vec3(.050,.088,.150),vec3(.012,.029,.074),e),right*.95);         // the cold opening
  c+=vec3(.16,.06,.022)*exp(-abs(d.y)*13.)*(1.-right*.7)*(.7+.4*uFlare);
  vec2 q=d.xz/(abs(d.y)+.16); float cl=f2(q*vec2(1.1,2.6)+3.)+.35*f2(q*5.);
  c=mix(c,c*.42+vec3(.012,.010,.014)+vec3(.05,.02,.008)*(1.-right),smoothstep(.55,.85,cl)*.85);
  vec2 g=floor(d.xy*420.); float st=step(.9972,h21(g))*smoothstep(.1,.25,d.y)*right*(1.-uSun); c+=st*.35*(1.-smoothstep(.5,.7,cl));
  return c*.8*(1.+uSun*4.5); }
vec4 smoke(float dep){                          // depth-aware upsample keeps silhouettes hard
  vec2 q=vUv*uSmokeRes-.5, f=fract(q), b=floor(q); vec4 s=vec4(0.); float W=0.;
  for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1); vec2 u=(b+o+.5)/uSmokeRes; float dd=abs(texture2D(uGeo,u).a); if(dd<.5) dd=400.;
    float w=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*(.002+1./(1.+abs(dd-dep)*.4)); s+=w*texture2D(uSmoke,u); W+=w; }
  return s/W; }
void main(){
  vec3 dir=rayAt(vUv); vec4 g=texture2D(uGeo,vUv); float dep=abs(g.a); if(dep<.5) dep=400.;
  vec4 s=smoke(dep); vec3 c;
  if(g.a>.5){ c=g.rgb; float hz=1.-.55*exp(-max(dep-88.,0.)/420.)-.45*exp(-max(dep-185.,0.)/120.);
    vec3 haze=mix(mix(vec3(.016,.019,.030),vec3(.040,.047,.068),smoothstep(-.12,.35,dir.x)*smoothstep(185.,330.,dep)),vec3(.10,.034,.011),exp(-abs(dir.x+.02)*4.6)*(.6+.4*uFlare))*(1.+uSun*3.); c=mix(c,haze,hz); }
  else if(g.a<-.5) c=vec3(0.); else c=sky(dir);
  c=c*s.a+s.rgb;
  float px=1./uPx;
  for(int i=0;i<10;i++){ if(uLan[i].w<=0.) continue; vec4 v=uVP*vec4(uLan[i].xyz,1.); vec2 q=v.xy/v.w*.5+.5;
    vec2 d=(vUv-q); d.x*=length(uRight)/length(uUp); float r=length(d)*uPx; float vis=smoothstep(-2.,-.5,dep-length(uLan[i].xyz-uCam));
    float z=uPx/900.; c+=vec3(1.,.6,.24)*uLan[i].w*(smoothstep(2.6*z,1.2*z,r)*3.*vis+.16*exp(-r/(7.*z))*mix(.12,1.,vis)); }
  vec4 v=uVP*vec4(uFire,1.); vec2 q=v.xy/v.w*.5+.5, d=vUv-q; d.x*=length(uRight)/length(uUp);
  float face=smoothstep(-.35,.5,uFireDir.y);
  c+=FIRE*(.4+.7*uFlare)*(.34*exp(-length(d)*15.)+.022*exp(-length(d)*5.))*face;
  gl_FragColor=vec4(c,g.a); }`

export const waterFrag = common + ray + /* glsl */`
uniform sampler2D uImg; uniform mat4 uVP; uniform float uRimAdd;
float rim(float x){ return 26.2+2.2*sin(x*.075+.6)+1.1*sin(x*.21+1.); }
void main(){
  vec4 g=texture2D(uImg,vUv); vec3 c=g.rgb;
  if(g.a<-.5){
    vec3 p=uCam+rayAt(vUv)*(-g.a); float zs=rim(p.x)+1.9; vec4 v=uVP*vec4(p.x,-2.5,zs,1.); float ys=v.y/v.w*.5+.5;
    vec4 vf=uVP*vec4(uFire,1.); float fx=vf.x/vf.w*.5+.5; float dy=max(ys-vUv.y,0.); float out_=max(p.z-zs,0.);
    float r1=n2w(vec2(p.x*.55,p.z*3.4)+uDrops.xy), r2=n2w(vec2(p.x*1.6,p.z*8.)+uDrops.zw); float rip=((r1-.5)*.7+(r2-.5)*.5)*(1.+.9*uGale);
    vec3 a=vec3(0.); float W=0.;
    for(int i=0;i<9;i++){ float k=float(i)/8.; float y=ys+dy*mix(1.1,2.9,k)+rip*.05*smoothstep(0.,6.,out_); float w=1.-.55*abs(k-.35);
      a+=w*min(texture2D(uImg,vec2(vUv.x+rip*.010*smoothstep(0.,4.,out_),y)).rgb,vec3(3.)); W+=w; }
    a/=W; float bars=smoothstep(-.32,.22,rip);
    c=a*mix(.30,.95,bars)*vec3(.92,.88,.90)+vec3(.006,.009,.015);
    c*=mix(.35,1.,smoothstep(0.,1.2,out_))*mix(.62,1.,exp(-abs(vUv.x-fx)*2.2)); }
  c=1.-exp(-c*1.55); c=pow(c,vec3(1./2.15));           // to display values before painting
  gl_FragColor=vec4(c,1.); }`

// Strokes follow the picture's own edges. Four short sectors keep the flattest paint.
export const paintFrag = common + /* glsl */`
uniform sampler2D uImg; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
void main(){
  vec2 e=uTexel*2.2*uK; float a=lum(texture2D(uImg,vUv+vec2(-e.x,-e.y)).rgb), b=lum(texture2D(uImg,vUv+vec2(0.,-e.y)).rgb), c=lum(texture2D(uImg,vUv+vec2(e.x,-e.y)).rgb),
    d=lum(texture2D(uImg,vUv+vec2(-e.x,0.)).rgb), f=lum(texture2D(uImg,vUv+vec2(e.x,0.)).rgb),
    g=lum(texture2D(uImg,vUv+vec2(-e.x,e.y)).rgb), h=lum(texture2D(uImg,vUv+vec2(0.,e.y)).rgb), k=lum(texture2D(uImg,vUv+vec2(e.x,e.y)).rgb);
  vec2 G=vec2(c+2.*f+k-a-2.*d-g, g+2.*h+k-a-2.*b-c); float m=length(G);
  vec2 px=vUv/uTexel/uK; float th=(n2(px/120.)*1.3-.65)+.32; vec2 calm=vec2(cos(th),sin(th));
  vec2 dir=normalize(mix(calm,vec2(-G.y,G.x)/(m+1e-4)*(dot(vec2(-G.y,G.x),calm)<0.?-1.:1.),smoothstep(.03,.16,m))+1e-5); vec2 nor=vec2(-dir.y,dir.x);
  vec2 wob=(vec2(n2(px/5.),n2(px/5.+40.))-.5)*1.5;
  float best=1e9; vec3 col=vec3(0.);
  for(int s=0;s<4;s++){ vec2 sg=vec2(s&1,s>>1)*2.-1.; vec3 mu=vec3(0.); vec3 sq=vec3(0.); float N=0.;
    for(int i=0;i<5;i++) for(int j=0;j<4;j++){ vec2 o=(dir*float(i)*1.55*sg.x+nor*float(j)*.85*sg.y+wob)*uK; vec3 t=texture2D(uImg,vUv+o*uTexel).rgb; mu+=t; sq+=t*t; N+=1.; }
    mu/=N; sq=abs(sq/N-mu*mu); float v=sq.r+sq.g+sq.b; if(v<best){ best=v; col=mu; } }
  float br=0.; for(int i=-4;i<5;i++) br+=n2((px+dir*float(i)*2.6)/1.7+9.); br=(br/9.-.5)*2.4+.5;
  gl_FragColor=vec4(col,br); }`

export const finalFrag = common + /* glsl */`
uniform sampler2D uImg; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
void main(){
  vec4 t=texture2D(uImg,vUv); vec3 c=t.rgb; vec2 e=uTexel*uK; vec4 r=texture2D(uImg,vUv+vec2(e.x,-e.y));
  float L=lum(c); float relief=(t.a-r.a)*.55+(L-lum(r.rgb))*.35;
  c*=1.+(t.a-.5)*.09; c+=relief*(.03+.12*L);
  vec2 px=vUv/uTexel/uK; float weave=(sin(px.x*2.05+n2(px*.2)*2.)*sin(px.y*2.05))*.5; c*=1.+weave*.035*(1.-.5*L);
  c=mix(c,vec3(L)*vec3(1.08,.97,.86),.06);                       // a little old varnish
  c=c*mix(vec3(1.),vec3(1.03,1.,.94),.6)+vec3(.012,.008,.007)*(1.-L);
  vec2 v=vUv-.5; c*=1.-.55*pow(length(v*vec2(1.05,1.))*1.25,3.4);
  gl_FragColor=vec4(c,1.); }`
