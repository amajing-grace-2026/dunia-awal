// ===== Dunia Awal — renderer GPU (WebGL2). CPU hanya mengirim posisi; semua piksel dihitung kartu grafis. =====
'use strict';

const TILT = 0.8;        // kemiringan bawaan (sin sudut kamera), juga dipakai kanvas cadangan
const ELEV = 190;        // tinggi puncak gunung (satuan dunia)
const HN = 400;          // resolusi peta tinggi
const elevOf = h => { const t = clamp((h - 0.44) / 0.56, 0, 1); return ELEV * t * Math.sqrt(t); };

const GLR = { ok: false, gl: null, cv: null, scale: 1, slow: 0, fast: 0, parts: [], hmap: null, year: 0, dayPh: 0.3, wind: [0, 0], cloud: 0.2, rain: 0, snowF: 0, ground: 0, last: 0 };

// tinggi tanah di titik dunia, untuk label dan klik (CPU)
function elevAt(x, y) {
  if (!GLR.ok || !GLR.hmap) return 0;
  const i = clamp(((x + W.R) / (2 * W.R) * HN) | 0, 0, HN - 1), j = clamp(((y + W.R) / (2 * W.R) * HN) | 0, 0, HN - 1);
  return elevOf(GLR.hmap[j * HN + i]);
}

const GL_ROT = `uniform vec4 uCam; // cos arah, sin arah, sin sudut, skala tinggi
vec2 vrot(vec2 p){ return vec2(p.x*uCam.x-p.y*uCam.y,p.x*uCam.y+p.y*uCam.x); }   // dunia -> arah kamera
vec2 vinv(vec2 p){ return vec2(p.x*uCam.x+p.y*uCam.y,-p.x*uCam.y+p.y*uCam.x); }  // kebalikannya
#define TL uCam.z
#define VZ uCam.w
`;
const GL_NOISE = `
uniform sampler2D uNoise;
float nz(vec2 p){ return texture(uNoise,p).r; }
float cloudAt(vec2 p, vec2 wind, float cover){
  vec2 q=(p+wind)/3100.; q+=(texture(uNoise,q*2.1+.37).rg-.5)*.10;
  float n=texture(uNoise,q).r*.50+texture(uNoise,q*2.7+vec2(.31,.17)-wind/9000.).g*.30+texture(uNoise,q*7.3+vec2(.11,.53)).r*.20;
  return smoothstep(.0,.15,n-(.68-cover*.30));
}`;

const VS_FULL = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,.0,1.); }`;

// langit + pulau melayang + medan
const FS_WORLD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uH, uMask, uWater;
uniform vec4 uView;           // ox, oy, sc, sy (piksel, y ke bawah)
uniform vec2 uRes, uWind, uFall;
uniform vec3 uSun, uSunC, uAmb, uSkyA, uSkyB, uMoonP, uSunP;
uniform vec4 uSea;            // bobot musim
uniform float uT, uSnow, uDry, uCloud, uDay, uR, uSteps, uWet, uMaxE, uYaw;
out vec4 o;
${GL_ROT}
${GL_NOISE}
vec4 hs(vec2 p){ return texture(uH,(p+uR)/(2.*uR)); }     // rgb: normal, a: tinggi
float el(float h){ float t=clamp((h-.44)/.56,0.,1.); return ${ELEV.toFixed(1)}*t*sqrt(t); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }

vec3 sky(vec2 f, vec2 q){
  vec2 u=f/uRes; float d=length((u-.5)*vec2(uRes.x/uRes.y,1.));
  vec3 c=mix(uSkyA,uSkyB,smoothstep(.0,1.,u.y*.75+d*.45));
  float night=1.-uDay;
  if(night>.02){
    vec2 s=(f+vec2(uYaw*uRes.y*.55,TL*uRes.y*.5))/max(2.,uRes.y/420.); vec2 id=floor(s/9.); float h=hash(id);
    vec2 cp=(id+.2+.6*vec2(hash(id+7.),hash(id+13.)))*9.;
    float st=step(.80,h)*smoothstep(1.25,.0,length(s-cp))*(.55+.45*sin(uT*(1.+h*3.)+h*90.));
    float neb=smoothstep(.45,.8,nz(u*vec2(.7,.5)+.1))*.5;
    c+=night*(st*vec3(.9,.95,1.)*1.2+neb*vec3(.10,.07,.22));
  }
  float sd=length(q-uSunP.xy), md=length(q-uMoonP.xy);
  c+=uSunP.z*(vec3(1.,.93,.7)*smoothstep(62.,52.,sd)+vec3(1.,.72,.36)*.55*exp(-sd/170.));
  float mo=smoothstep(46.,42.,md)*uMoonP.z; c=mix(c,vec3(.93,.95,1.)*(.82+.25*nz((q-uMoonP.xy)/190.)),mo); c+=uMoonP.z*vec3(.35,.45,.8)*.35*exp(-md/110.);
  // lautan awan di bawah pulau
  vec2 w=vec2(u.x*uRes.x/uRes.y*.55+uWind.x*.00004+uYaw*.35,u.y*1.3);
  float cl=nz(w)*.6+nz(w*2.3+.4)*.4; cl=smoothstep(.40,.72,cl+(u.y-.62)*.55);
  return mix(c,mix(vec3(.10,.12,.22),vec3(.93,.96,1.),uDay)*mix(.75,1.,cl),cl*.62*smoothstep(.25,.95,u.y));
}

void main(){
  vec2 f=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 q=vec2(f.x-uView.x,f.y-uView.y)/uView.z;          // satuan dunia, belum dimiringkan
  float R=uR; gl_FragDepth=1.;
  // telusuri dari depan ke belakang: gunung menutupi yang di belakangnya
  float hit=0.; vec2 p=vec2(q.x,q.y/TL); vec4 H=vec4(0.);
  if(abs(q.x)<R){
    float hw=sqrt(R*R-q.x*q.x), y1=min((q.y+uMaxE*VZ)/TL,hw), y0=max(q.y/TL,-hw);
    if(y1>=y0){
      float st=(y1-y0)/uSteps, y=y1, prev=y1; float dP=1e3;
      for(int i=0;i<=int(uSteps);i++){
        float dd=y*TL-el(hs(vinv(vec2(q.x,y))).a)*VZ-q.y;      // <=0: permukaan setinggi/lebih tinggi dari sinar
        if(dd<=.0){ float a=y,b=prev; for(int k=0;k<5;k++){ float m=(a+b)*.5; if(m*TL-el(hs(vinv(vec2(q.x,m))).a)*VZ-q.y<=0.) a=m; else b=m; } y=a; hit=1.; break; }
        prev=y; y-=st;
      }
      if(hit<.5 && q.y/TL>=-hw && q.y/TL<=hw){ y=q.y/TL; hit=1.; }
      p=vec2(q.x,y);
    }
  }
  vec3 c; float vy=p.y; p=vinv(p);                      // p kini titik dunia, vy kedalaman dari kamera
  if(hit>.5){
    H=hs(p); float h=H.a; vec2 uv=(p+R)/(2.*R);
    float n1=nz(p/240.), n2=texture(uNoise,p/137.).g, n3=texture(uNoise,mat2(.8,.6,-.6,.8)*p/71.).r, n4=texture(uNoise,mat2(.6,-.8,.8,.6)*p/47.).g;
    vec4 m=texture(uMask,uv+(vec2(n2,n3)-.5)*.014);
    float forest=smoothstep(.3,.7,m.r), flower=smoothstep(.35,.7,m.g), sand=smoothstep(.25,.75,m.b);
    float wv=texture(uWater,uv+(vec2(n3,n2)-.5)*.0035).r;
    float hill=smoothstep(.47,.57,h+(n2-.5)*.08), rock=smoothstep(.62,.72,h+(n2-.5)*.13), peak=smoothstep(.80,.88,h+(n3-.5)*.12);
    float t=n1*.45+n2*.3+n3*.25;
    vec3 gA=uSea.x*vec3(.36,.60,.20)+uSea.y*vec3(.27,.51,.16)+uSea.z*vec3(.60,.50,.20)+uSea.w*vec3(.45,.47,.30);
    vec3 gB=uSea.x*vec3(.56,.76,.31)+uSea.y*vec3(.46,.65,.24)+uSea.z*vec3(.78,.62,.27)+uSea.w*vec3(.60,.59,.42);
    vec3 g=mix(gA,gB,smoothstep(.3,.7,t)); g*=.92+.16*n4;
    g=mix(g,g*vec3(1.35,1.12,.62),uDry*.55);
    c=mix(g,mix(gA*.62,gA*.86,n3),forest);
    c=mix(c,g*vec3(1.05,1.07,.80),flower*.55);
    { vec2 fid=floor(p/6.); float fh=hash(fid); float dt=length(fract(p/6.)-.5-.62*(vec2(hash(fid+3.),hash(fid+9.))-.5));
      vec3 fc=fh<.25?vec3(1.,.82,.25):fh<.5?vec3(.96,.45,.66):fh<.75?vec3(1.):vec3(.68,.50,.95);
      c=mix(c,fc,flower*step(.42,hash(fid+21.))*smoothstep(.22,.10,dt)*smoothstep(.5,1.6,uView.z)*(uSea.x+uSea.y*.9+uSea.z*.25)); }
    c=mix(c,mix(vec3(.46,.47,.24),vec3(.60,.58,.33),t)*mix(vec3(1.),gB/vec3(.5,.62,.27),.4),hill*.8);
    float strat=.5+.5*sin(h*150.+n2*9.);
    c=mix(c,mix(vec3(.40,.37,.36),vec3(.61,.57,.53),strat*.45+n3*.55),rock);
    c=mix(c,mix(vec3(.80,.70,.48),vec3(.93,.85,.63),n3),sand*(1.-hill));
    float snow=clamp(max(peak,uSnow*smoothstep(.12,.55,n2*.5+n3*.5+uSnow*.35)*(.92-.18*forest)),0.,1.);
    c=mix(c,vec3(.93,.96,1.),snow);
    // cahaya
    vec3 N=normalize(H.xyz+vec3(n3-.5,n4-.5,0.)*(.10+.5*rock)*(1.-snow*.6));
    float dif=max(0.,dot(N,uSun)), sh=1.;
    if(uSteps>10.){ float base=el(h); for(int i=1;i<=6;i++){ float s=float(i)*17.; vec2 sp=p+uSun.xy/max(.25,uSun.z)*s; sh=min(sh,1.-smoothstep(0.,14.,el(hs(sp).a)-base-s)); } }
    float cs=1.-.42*cloudAt(p+uSun.xy*150.,uWind,uCloud)*uDay;
    vec3 L=uAmb+uSunC*dif*mix(.35,1.,sh)*cs;
    c*=L*(1.-.18*uWet*(1.-snow));
    // air
    float w=smoothstep(.36,.50,wv)*(1.-rock*.0);
    if(w>.001){
      float deep=smoothstep(.42,.95,wv);
      vec2 r1=texture(uNoise,p/70.+vec2(uT*.011,uT*.017)).rg-.5, r2=texture(uNoise,p/31.-vec2(uT*.019,uT*.008)).gr-.5;
      float cal=smoothstep(.35,2.2,uView.z); vec3 wn=normalize(vec3((r1+r2)*mix(.35,.75,cal),1.));
      vec3 wc=mix(vec3(.22,.62,.66),vec3(.05,.25,.47),deep); wc=mix(wc,uSkyA*.9+.06,.28+.25*(1.-wn.z));
      float sp=pow(max(0.,dot(normalize(uSun+vec3(vinv(vec2(0.,.45)),1.)),wn)),70.);
      wc*=uAmb+uSunC*.82*cs; wc+=sp*uSunC*.5*cs*(.25+.75*cal); wc=mix(vec3(dot(wc,vec3(.3,.59,.11))),wc,.62+.38*uDay);
      float foam=smoothstep(.62,.50,wv+.05*sin(uT*1.3+n1*22.)+.08*(n3-.5))*smoothstep(.36,.46,wv); wc=mix(wc,vec3(.95,.99,1.)*L,foam*.55);
      float ice=uSnow*smoothstep(.35,.6,n2+(.9-wv)*.4); wc=mix(wc,vec3(.80,.90,.97)*L,ice*.75);
      c=mix(c,wc,w);
    }
    float e=length(p)/R; c*=1.-.30*smoothstep(.985,1.,e);
    gl_FragDepth=clamp(.5-vy/2800.,0.,1.);
  } else {
    c=sky(f,q);
    if(abs(q.x)<R){
      float hw=sqrt(R*R-q.x*q.x), d=(q.y-TL*hw)/VZ, k=q.x/R; vec2 rim=vinv(vec2(q.x,hw)); float ar=atan(rim.y,rim.x)/6.2831853;
      if(d>0.){
        float a1=textureLod(uNoise,vec2(ar*7.,.3),0.).r, a2=textureLod(uNoise,vec2(ar*30.,.7),0.).r, a3=textureLod(uNoise,vec2(ar*90.,.1),0.).r;
        float dep=pow(max(0.,1.-k*k),.75)*(95.+330.*a1)+(a2-.5)*150.*(1.-k*k)+a3*26.;
        if(d<dep){
          float n=textureLod(uNoise,vec2(ar*33.,d/260.),0.).r, nn=textureLod(uNoise,vec2(ar*100.,d/85.),clamp(1.5-log2(max(.2,uView.z)),0.,5.)).g;
          float ly=.5+.5*sin(d*.10+n*11.);
          vec3 r=mix(vec3(.29,.21,.17),vec3(.52,.41,.32),ly*.4+nn*.6); r=mix(r,vec3(.33,.31,.36),smoothstep(60.,240.,d));
          r=mix(vec3(.36,.24,.14)*(.7+.6*nn),r,smoothstep(8.,26.,d+n*12.));
          r=mix(mix(vec3(.30,.50,.17),vec3(.92,.95,1.),uSnow),r,smoothstep(3.,8.+nn*16.,d));
          float side=.60+.5*smoothstep(1.,-1.,k)+.28*(nn-.5);
          r*=(uAmb+uSunC*.55)*side*mix(1.05,.45,d/dep);
          c=mix(r,c,smoothstep(.55,1.,d/dep)*.35);
        }
      }
      // air terjun di tempat sungai keluar dari dunia
      vec2 fl=vrot(uFall); if(fl.y>0.&&d>-3.){ float fw=17.+d*.035, x=abs(q.x-fl.x+sin(d*.02+uT)*1.5);
        float str=texture(uNoise,vec2(q.x/26.,d/260.-uT*.55)).g; float al=smoothstep(fw,fw*.45,x)*(1.-smoothstep(230.,620.,d));
        c=mix(c,mix(vec3(.45,.75,.90),vec3(1.),smoothstep(.35,.7,str))*(uAmb+uSunC*.8),al*(.65+.35*str)); }
    }
  }
  o=vec4(pow(clamp(c,0.,1.),vec3(.95)),1.);
}`;

// sprite ber-instance. uMode: 0 berdiri, 1 hamparan tanah, 2 bayangan, 3 partikel
const VS_SPR = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec4 a0;   // x, y, ukuran, angkat (mode 1: panjang)
layout(location=1) in vec4 a1;   // sel, balik, goyang, putar
layout(location=2) in vec4 a2;   // warna kain/tint, a=pancaran
layout(location=3) in vec4 a3;   // kulit, a=1 berarti sprite manusia
uniform sampler2D uH; uniform vec4 uView; uniform vec2 uRes; uniform vec3 uSun; uniform float uT,uR,uWindS; uniform int uMode;
${GL_ROT}
out vec2 vUv; out vec4 vT; out vec4 vS; out float vY;
float el(vec2 p){ float h=texture(uH,(p+uR)/(2.*uR)).a; float t=clamp((h-.44)/.56,0.,1.); return ${ELEV.toFixed(1)}*t*sqrt(t); }
void main(){
  vec2 c=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:0.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.); // y=0 atas
  float cr=cos(a1.w), sr=sin(a1.w); vec2 s; vec2 g=vrot(a0.xy); float dz=1.5, H=clamp(VZ,.72,1.08);
  if(uMode==1){ vec2 l=(c-.5)*vec2(a0.w,a0.z); vec2 gw=a0.xy+vec2(l.x*cr-l.y*sr,l.x*sr+l.y*cr); g=vrot(gw); s=vec2(uView.x+g.x*uView.z,uView.y+g.y*uView.w-el(gw)*VZ*uView.z); dz=7.; }
  else {
    float up=.96-c.y, x=(c.x-.5)*a0.z; float sw=a1.z*sin(uT*(1.4+uWindS*.12)+a0.x*.05+a0.y*.03)*(.02+uWindS*.0045)*max(0.,up)*a0.z;
    if(uMode==2){ float hgt=max(0.,up)*a0.z; vec2 d=vrot(-uSun.xy)/max(.38,uSun.z)*.62; g+=vec2(x+sw+d.x*hgt,(up<0.?-up*a0.z*.3:0.)+d.y*hgt); s=vec2(uView.x+g.x*uView.z,uView.y+g.y*uView.w-el(a0.xy)*VZ*uView.z); dz=6.; }
    else { vec2 l=a1.w!=0.?vec2(x*cr-(c.y-.5)*a0.z*sr,x*sr+(c.y-.5)*a0.z*cr-.46*a0.z):vec2(x+sw,-up*a0.z);
      s=vec2(uView.x+(g.x+l.x)*uView.z,uView.y+g.y*uView.w+((l.y-a0.w)*H-el(a0.xy)*VZ)*uView.z); }
  }
  float dep=clamp(.5-((uMode==1?g.y:vrot(a0.xy).y)+dz)/2800.,.0,1.);
  gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,dep*2.-1.,1.);
  vec2 t=vec2(a1.y<0.?1.-c.x:c.x,c.y); float per=16.; float ci=floor(a1.x+.5);
  vUv=(vec2(mod(ci,per),floor(ci/per))+.012+t*.976)/per; vT=a2; vS=a3; vY=c.y;
}`;
const FS_SPR = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uAtlas; uniform vec3 uLight; uniform int uMode; uniform float uShadow;
in vec2 vUv; in vec4 vT; in vec4 vS; in float vY; out vec4 o;
void main(){
  vec4 t=texture(uAtlas,vUv);
  if(uMode==2){ if(t.a<.45) discard; o=vec4(.03,.04,.12,uShadow); return; }
  if(uMode==3){ o=vec4(t.rgb*vT.rgb,t.a)*vT.a; o.a=max(o.a*vS.r,max(o.r,max(o.g,o.b))*.8*(1.-vS.r)); return; } // vS.r=0: cahaya; menumpuk tanpa jadi putih silau
  if(uMode==1){ if(t.a<.02) discard; o=vec4(t.rgb*uLight,t.a); return; }
  if(t.a<.10) discard;
  vec3 c=t.rgb/t.a;
  if(vS.a>.5) c=clamp(c.r*vS.rgb*1.05+c.g*vT.rgb*1.05+c.b*vec3(1.,.97,.93),0.,1.); else c*=vT.rgb;
  c*=mix(uLight*(1.04-.16*vY),vec3(1.05),vT.a);
  o=vec4(pow(clamp(c,0.,1.),vec3(.95)),smoothstep(.10,.62,t.a));
}`;

// awan, hujan, salju, vinyet
const FS_OVER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec4 uView; uniform vec2 uRes,uWind; uniform vec3 uAmb,uSunC,uSun; uniform float uR,uCloud,uFade,uRain,uSnowF,uT,uDay,uFlash,uLean;
out vec4 o;
${GL_ROT}
${GL_NOISE}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 f=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec4 c=vec4(0.);
  if(uFade>.01){
    vec2 p=vinv(vec2(f.x-uView.x,f.y-uView.y+250.*VZ*uView.z)/uView.zw); float e=length(p)/uR;
    if(e<1.12){ float d=cloudAt(p,uWind,uCloud); if(d>.004){ float d2=cloudAt(p+vec2(-26.,-34.),uWind,uCloud);
      float lit=clamp(.80+(d-d2)*.55,.45,1.12); vec3 cc=mix(vec3(1.),vec3(.60,.63,.70),smoothstep(.62,1.,uCloud))*lit;
      float a=d*uFade*.86*smoothstep(1.12,.9,e); c=vec4(cc*(uAmb*.9+uSunC*.62)*a,a); } }
  }
  float px=max(1.,uRes.y/760.);
  if(uRain>.01) for(int i=0;i<3;i++){ float z=1.+float(i)*.55; vec2 u=f/px/z; u.x+=u.y*uLean; u.y-=uT*(900.+float(i)*160.)/z; vec2 g=vec2(15.,62.); vec2 id=floor(u/g); float h=hash(id+float(i)*31.);
    vec2 l=fract(u/g); float s=step(h,uRain*.55)*smoothstep(.10,.0,abs(l.x-.2-.6*hash(id+5.)))*smoothstep(0.,.25,l.y)*smoothstep(.62,.3,l.y); c+=vec4(.72,.82,.96,.75)*s*.42*(.35+.65*uDay)*(1.-c.a*.4); }
  if(uSnowF>.01) for(int i=0;i<4;i++){ float z=.7+float(i)*.45; vec2 u=f/px/z; u.y-=uT*62.; u.x+=sin(uT*.7+float(i)*2.+u.y*.012)*16.+u.y*uLean; vec2 g=vec2(34.); vec2 id=floor(u/g); float h=hash(id+float(i)*17.);
    float s=step(h,uSnowF*.6)*smoothstep(.10,.03,length(fract(u/g)-.25-.5*vec2(hash(id+3.),hash(id+8.)))); c=mix(c,vec4(vec3(.96,.98,1.)*(.4+.6*uDay),1.),s*.85); }
  float v=smoothstep(.45,1.05,length(f/uRes-.5)*1.25)*.42; c=vec4(c.rgb*(1.-v),c.a+v*(1.-c.a));
  o=mix(c,vec4(.92,.95,1.,1.),uFlash*.5);
}`;

class Batch {
  constructor(gl, cap, dyn) {
    this.gl = gl; this.dyn = dyn; this.n = 0; this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer(); this.alloc(cap);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const S0 = 40;
    [[0, 4, gl.FLOAT, false, 0], [1, 4, gl.FLOAT, false, 16], [2, 4, gl.UNSIGNED_BYTE, true, 32], [3, 4, gl.UNSIGNED_BYTE, true, 36]].forEach(([i, n, t, nm, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, nm, S0, off); gl.vertexAttribDivisor(i, 1); });
    gl.bindVertexArray(null);
  }
  alloc(cap) { const old = this.f; this.cap = cap; this.buf = new ArrayBuffer(cap * 40); this.f = new Float32Array(this.buf); this.u = new Uint32Array(this.buf); if (old) this.f.set(old); this.size = 0; }
  add(x, y, s, lift, cell, flip, sway, rot, tint, skin) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++ * 10, f = this.f; f[i] = x; f[i + 1] = y; f[i + 2] = s; f[i + 3] = lift; f[i + 4] = cell; f[i + 5] = flip; f[i + 6] = sway; f[i + 7] = rot; this.u[i + 8] = tint; this.u[i + 9] = skin;
  }
  upload() {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    if (this.size !== this.cap) { gl.bufferData(gl.ARRAY_BUFFER, this.cap * 40, this.dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); this.size = this.cap; }
    if (this.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f, 0, this.n * 10);
  }
  draw() { if (!this.n) return; this.gl.bindVertexArray(this.vao); this.gl.drawArraysInstanced(this.gl.TRIANGLES, 0, 6, this.n); }
}
const rgba = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
const hex = (s, a = 0) => rgba(parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), a);
const WHITE = rgba(255, 255, 255, 0);

function glInit() {
  if (new URLSearchParams(location.search).get('gl') === '0') return false;
  const cv = document.getElementById('gl'); if (!cv) return false;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: true, stencil: true, depth: true, powerPreference: 'high-performance' });
  if (!gl) return false;
  const G = GLR; G.gl = gl; G.cv = cv;
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    gl.useProgram(p); ['uH', 'uMask', 'uWater', 'uNoise', 'uAtlas'].forEach((k, i) => { if (u[k]) gl.uniform1i(u[k], i); });
    return { p, u };
  };
  try { G.pw = prog(VS_FULL, FS_WORLD); G.ps = prog(VS_SPR, FS_SPR); G.po = prog(VS_FULL, FS_OVER); }
  catch (e) { console.warn('Renderer GPU tidak bisa dipakai, memakai kanvas biasa:', e.message); cv.hidden = true; return false; }
  G.tex = {};
  // noise berulang mulus
  const N = 256, nd = new Uint8Array(N * N * 4), r = mulberry32(5);
  const fbmT = () => { const out = new Float32Array(N * N); let amp = 0.5; for (let o = 0, c = 4; o < 5; o++, c *= 2, amp *= 0.55) { const gd = new Float32Array(c * c).map(() => r()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * c, fy = y / N * c, ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b), i1 = (ix + 1) % c, j1 = (iy + 1) % c; out[y * N + x] += amp * ((gd[iy * c + ix] * (1 - sx) + gd[iy * c + i1] * sx) * (1 - sy) + (gd[j1 * c + ix] * (1 - sx) + gd[j1 * c + i1] * sx) * sy); } } let mn = 9, mx = -9; for (const v of out) { mn = Math.min(mn, v); mx = Math.max(mx, v); } return out.map(v => (v - mn) / (mx - mn)); };
  const na = fbmT(), nb = fbmT(); for (let i = 0; i < N * N; i++) { nd[i * 4] = na[i] * 255; nd[i * 4 + 1] = nb[i] * 255; nd[i * 4 + 2] = r() * 255; nd[i * 4 + 3] = 255; }
  G.tex.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.tex.noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, nd); gl.generateMipmap(gl.TEXTURE_2D); texp(gl, gl.REPEAT, true);
  buildAtlas();
  G.tex.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.tex.atlas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ATLAS.cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); texp(gl, gl.CLAMP_TO_EDGE, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 4);
  ATLAS.cv.width = ATLAS.cv.height = 1; // bebaskan memori CPU
  G.vaoE = gl.createVertexArray();
  G.bTree = new Batch(gl, 2800, false); G.bDecal = new Batch(gl, 1500, true); G.bDyn = new Batch(gl, 1500, true); G.bPart = new Batch(gl, 900, true);
  if (matchMedia('(max-width:900px)').matches) G.scale = 0.8;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G.ok = false; cv.hidden = true; buildTerrain2D(); });
  G.ok = true; return true;
}
function texp(gl, wrap, mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }

// kirim data dunia baru ke GPU
function glWorld() {
  const G = GLR, gl = G.gl, w = S.world, R = W.R, n = W.G;
  // isi sel di luar lingkaran dengan tinggi tepi supaya pinggir tidak menukik
  const src = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { let x = w.cx(i), y = w.cy(i); const d = Math.hypot(x, y); if (d > R * 0.975) { x *= R * 0.975 / d; y *= R * 0.975 / d; } src[i] = w.hAt(x, y); }
  const at = (x, y) => src[clamp(y, 0, n - 1) * n + clamp(x, 0, n - 1)];
  const H = new Float32Array(HN * HN), bs = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
  for (let j = 0; j < HN; j++) { const fy = (j + 0.5) / HN * n - 0.5, iy = Math.floor(fy), by = bs(fy - iy); for (let i = 0; i < HN; i++) { const fx = (i + 0.5) / HN * n - 0.5, ix = Math.floor(fx), bx = bs(fx - ix); let v = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) v += at(ix + a - 1, iy + b - 1) * bx[a] * by[b]; H[j * HN + i] = v; } }
  G.hmap = H; { let m = 0; for (const v of H) if (v > m) m = v; G.maxE = elevOf(m) + 2; }
  const d = new Float32Array(HN * HN * 4), cs = 2 * R / HN, hh = (i, j) => { const v = H[clamp(j, 0, HN - 1) * HN + clamp(i, 0, HN - 1)]; return elevOf(v) + v * 130; };
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) { const dx = (hh(i + 1, j) - hh(i - 1, j)) / (2 * cs), dy = (hh(i, j + 1) - hh(i, j - 1)) / (2 * cs), l = Math.hypot(dx, dy, 1), o = (j * HN + i) * 4; d[o] = -dx / l; d[o + 1] = -dy / l; d[o + 2] = 1 / l; d[o + 3] = H[j * HN + i]; }
  const mk = (k, fn) => { if (!G.tex[k]) G.tex[k] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.tex[k]); fn(); texp(gl, gl.CLAMP_TO_EDGE, false); };
  mk('h', () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, HN, HN, 0, gl.RGBA, gl.FLOAT, d));
  const m = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const t = w.type[i]; m[i * 4] = t === 5 ? 255 : 0; m[i * 4 + 1] = t === 9 ? 255 : 0; m[i * 4 + 2] = t === 3 ? 255 : 0; m[i * 4 + 3] = 255; }
  mk('mask', () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, m));
  // peta air: danau dari sel, sungai dari jalurnya agar tepinya mulus
  const s1 = document.createElement('canvas'); s1.width = s1.height = n; const g1 = s1.getContext('2d'), im = g1.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = w.type[i] === 1 ? 255 : 0; im.data[i * 4 + 3] = 255; } g1.putImageData(im, 0, 0);
  const T = 1024, k = T / (2 * R), c2 = document.createElement('canvas'); c2.width = c2.height = T; const g2 = c2.getContext('2d');
  g2.imageSmoothingQuality = 'high'; g2.filter = 'blur(5px)'; g2.drawImage(s1, 0, 0, T, T); g2.globalCompositeOperation = 'lighten'; g2.lineCap = g2.lineJoin = 'round';
  for (const pts of w.rivers) { for (const [f, col, bl] of [[2.5, '#8c8c8c', 3], [1.5, '#ffffff', 2]]) { g2.filter = `blur(${bl}px)`; g2.strokeStyle = col; for (let i = 0; i + 1 < pts.length; i += 6) { g2.lineWidth = Math.max(5, pts[i].w * f * k * 1.5); g2.beginPath(); for (let q = i; q <= Math.min(i + 7, pts.length - 1); q++) { const x = (pts[q].x + R) * k, y = (pts[q].y + R) * k; q === i ? g2.moveTo(x, y) : g2.lineTo(x, y); } g2.stroke(); } } }
  mk('water', () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2));
  const e = w.rivers[w.rivers.length - 1].slice(-1)[0], ed = Math.hypot(e.x, e.y); G.fall = [e.x / ed * R, e.y / ed * R];
  G.parts.length = 0; G.treeSea = -1; S.floraDirty = true;
}

const PRES = { pohon: 3.1, buah: 3, pinus: 3.4, palem: 3.4, semak: 2.2 };
function glTrees(year) {
  const G = GLR, b = G.bTree, id = ATLAS.id; b.n = 0;
  for (let i = 0; i < S.flora.length; i++) {
    const f = S.flora[i]; if (!f.alive) continue;
    const s = Math.floor((((year + ((i * 0.618) % 1) * 0.07) % 1 + 1) % 1) * 4), v = i % 3; let c;
    if (f.kind === 'pinus') c = id[`pinus${i % 2}_${s === 3 ? 1 : 0}`]; else if (f.kind === 'palem') c = id.palem;
    else if (f.kind === 'semak') c = id[`semak_${s === 3 ? 3 : s === 0 ? 0 : 1}`]; else c = f.kind === 'buah' && s < 3 ? id['buah_' + s] : id[`pohon${v}_${s}`];
    const l = 225 + (i * 37 % 31); b.add(f.x, f.y, f.size * PRES[f.kind], 0, c, i & 1 ? 1 : -1, f.kind === 'semak' ? 0.4 : 1, 0, rgba(l, l, l - 8, 0), 0);
  }
  b.upload();
}
function glDecals(year) {
  const G = GLR, b = G.bDecal, id = ATLAS.id, s = Math.floor(year % 1 * 4); b.n = 0;
  for (const q of S.burns || []) { const age = (S.day - q.day) / YEAR_DAYS; if (age < 3) b.add(q.x, q.y, q.r * 2.1 * (1 - age * 0.2), q.r * 2.1, id.hangus, 1, 0, 0, WHITE, 0); }
  if (has('roda')) for (const [p, q] of villageLinks()) {
    const L = Math.hypot(q.x - p.x, q.y - p.y), a = Math.atan2(q.y - p.y, q.x - p.x), n = Math.ceil(L / 26), car = has('mobil'), sg = L / n;
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f; b.add(x, y, car ? 13 : 9, sg + 1, car ? id.jalan1 : id.jalan0, 1, 0, a, WHITE, 0); if (has('kereta_api')) b.add(x - Math.sin(a) * 12, y + Math.cos(a) * 12, 9, sg + 0.5, id.rel, 1, 0, a, WHITE, 0); }
  }
  for (const v of S.villages) for (const f of v.fieldSpots) b.add(f.x, f.y, 27, 27, id['ladang' + (s === 0 && (f.x * 7 | 0) % 3 ? 1 : s)], 1, 0, f.rot, WHITE, 0);
  b.upload();
}

const CLOTH_GL = ['#4a86cf', '#d2503f', '#9a58c4', '#38b089', '#e6a52c', '#5a6cc4', '#e07a9c', '#6fae48'].map(c => hex(c));
const LEATHER = ['#a5713f', '#8f5f35', '#bb8650'].map(c => hex(c)), LEAFC = ['#5f9e3a', '#4a8433'].map(c => hex(c)), SKIN_GL = ['#a86f4a', '#c08558', '#dca274', '#8a5638', '#cd9164', '#eab98c'].map(c => hex(c, 255));

function part(o) { if (GLR.parts.length < 420) GLR.parts.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 0, z: 0, s: 10, s1: null, life: 1, c: [255, 255, 255], add: 0, a: 1, cell: ATLAS.id.cahaya, ...o }); }
function burst(e, k) {
  const id = ATLAS.id, em = (c, s = 26) => part({ x: e.x, y: e.y, z: 22 * k, vz: 20 * k, s: s * k, life: 2.4, cell: id[c], a: 1 });
  if (e.t === 'nikah') { em('❤️'); for (let i = 0; i < 7; i++) part({ x: e.x, y: e.y, z: 12 * k, vx: (Math.random() - 0.5) * 34 * k, vz: (14 + Math.random() * 26) * k, s: 10 * k, life: 1.8, cell: id['❤️'] }); }
  else if (e.t === 'lahir') { em('👶', 24); for (let i = 0; i < 6; i++) part({ x: e.x, y: e.y, z: 10 * k, vx: (Math.random() - 0.5) * 40 * k, vz: Math.random() * 34 * k, s: 9 * k, life: 1.3, c: [255, 225, 140], add: 1 }); }
  else if (e.t === 'mati') { part({ x: e.x, y: e.y, z: 6 * k, vz: 34 * k, s: 26 * k, life: 2.6, c: [170, 205, 255], add: 1, a: 0.8 }); if (e.big) em('🕯️'); }
  else if (e.t === 'desa') { em('🏕️', 34); part({ x: e.x, y: e.y, s: 12 * k, s1: 110 * k, a: 0.45, life: 1.6, cell: id.cincin, c: [255, 220, 130], add: 1 }); }
  else if (e.t === 'kuasa') {
    if (e.icon in id) em(e.icon, 38); const col = { '🌧️': [120, 190, 255], '🌾': [190, 240, 110], '💚': [110, 255, 160], '❤️': [255, 140, 170], '⚡': [200, 200, 255] }[e.icon] || [255, 220, 130];
    for (let q = 0; q < 3; q++) part({ x: e.x, y: e.y, s: 14 * k, s1: (90 + q * 45) * k, a: 0.45, life: 1.8, cell: id.cincin, c: col, add: 1, t: -q * 0.3 });
    for (let i = 0; i < 44; i++) { const a = Math.random() * 6.283, d = Math.random() * 60 * k; part({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, z: 2, vz: (18 + Math.random() * 40) * k, s: (5 + Math.random() * 6) * k, life: 1.6 + Math.random() * 1.2, c: col, add: 1, t: -Math.random() * 0.8 }); }
  }
  else if (e.t === 'temu') {
    em(e.icon in id ? e.icon : '💡', 40); part({ x: e.x, y: e.y, s: 12 * k, s1: 120 * k, a: 0.4, life: 1.4, cell: id.cincin, c: [255, 214, 107], add: 1 });
    const cols = [[255, 200, 90], [120, 220, 255], [255, 130, 170], [160, 255, 150]];
    for (let q = 0; q < 3; q++) for (let i = 0; i < 16; i++) { const a = i * 0.3927, sp = 46 + q * 20; part({ x: e.x, y: e.y, z: (45 + q * 26) * k, vx: Math.cos(a) * sp * k, vz: Math.sin(a) * sp * k, g: -26 * k, s: 6.5 * k, life: 1.5 + q * 0.3, c: cols[(q + i % 2) % 4], add: 1, t: -q * 0.28 }); }
  }
}

function glEntities(k, zf, dt, night, moving) {
  const G = GLR, b = G.bDyn, p = G.bPart, id = ATLAS.id, t = VIS.t, ks = k * zf; b.n = 0; p.n = 0;
  const glow = (x, y, s, z, r, g, bl, a) => p.add(x, y, s, z, id.cahaya, 1, 0, 0, rgba(r, g, bl, clamp(a, 0, 1) * 255 | 0), 0);
  const lamp = has('lampu'), fire = has('api');
  // rumah
  const hs = 17 * ks;
  for (const hh of S.households.values()) {
    if (!hh.shelter) continue; const v = hh.id % 2, c = hh.shelter === 1 ? id['gubuk' + v] : hh.shelter === 2 ? id['kayu' + v] : hh.shelter === 3 ? id['batu' + v] : id['modern' + hh.id % 4];
    const s = hs * (hh.shelter === 4 ? 1.5 : 0.9 + hh.shelter * 0.1); b.add(hh.x, hh.y, s, 0, c, hh.id % 3 ? 1 : -1, 0, 0, WHITE, 0);
    if (night > 0.05 && (lamp || (fire && hh.shelter > 1))) glow(hh.x, hh.y + 2, s * (lamp ? 2.1 : 1.35), -s * 0.4, 255, lamp ? 214 : 165, lamp ? 130 : 70, night * (lamp ? 0.30 : 0.26));
  }
  for (const v of S.villages) {
    if (!v.alive) continue; const r = 26 * ks, put = (n, dx, dy, s) => b.add(v.x + dx * ks, v.y + dy * ks, s * ks, 0, id[n], 1, 0, 0, WHITE, 0);
    if (fire) { const fl = 1 + Math.sin(t * 11 + v.id * 3) * 0.08 + Math.sin(t * 17 + v.id) * 0.05; b.add(v.x, v.y, 15 * ks * fl, 0, id.api, Math.sin(t * 8 + v.id) > 0 ? 1 : -1, 0, 0, rgba(255, 255, 255, 235), 0); glow(v.x, v.y + 1, (52 + Math.sqrt(v.pop) * 5) * ks * fl, -18 * ks, 255, 150, 60, 0.14 + night * 0.46); if (Math.random() < dt * 1.6) part({ x: v.x, y: v.y, z: 10 * ks, vx: Math.cos(S.weather.windA) * 5 * ks, vz: 14 * ks, s: 6 * ks, s1: 22 * ks, life: 2.6, cell: id.asap, c: [150, 150, 155], a: 0.32 }); }
    if (has('pemakaman')) put('makam', 40, -30, 15);
    if (has('lumbung') && v.fieldSpots.length) put('lumbung', -40, 14, 21);
    if (has('kincir') && v.waterSpot) b.add(v.waterSpot.x, v.waterSpot.y, 23 * ks, 0, id.kincir, 1, 0, 0, WHITE, 0);
    if (has('kincir_angin')) { put('kincir_angin', 46, 26, 27); b.add(v.x + 46 * ks + CAMV.s * 0.5 * ks, v.y + 26 * ks + CAMV.c * 0.5 * ks, 27 * ks, 9 * ks, id.baling, 1, 0, t * (0.6 + S.weather.windS * 0.12) + v.id, WHITE, 0); }
    if (has('hukum') && v.pop > 20) put('balai', 20, 18, 27);
    if (has('cetak') && v.pop > 30) put('pustaka', -18, 34, 22);
    if (has('tekstil') && v.pop > 25) { put('pabrik', -44, -28, 32); if (Math.random() < dt * 2.4) part({ x: v.x - 44 * ks - 6 * ks * CAMV.c, y: v.y - 28 * ks + 6 * ks * CAMV.s, z: 27 * ks, vx: Math.cos(S.weather.windA) * 9 * ks, vz: 11 * ks, s: 7 * ks, s1: 34 * ks, life: 3.4, cell: id.asap, c: [105, 105, 112], a: 0.42 }); }
    if (has('radio') && v.pop > 20) { put('antena', 36, 44, 30); if (Math.sin(t * 3 + v.id) > 0) glow(v.x + 36 * ks, v.y + 44.5 * ks, 11 * ks, 21 * ks, 255, 60, 40, 0.9); }
    if (has('surya') && v.pop > 20) put('surya', -54, 40, 20);
    let i = 0; for (const kind in v.herd) { const n = Math.min(6, Math.ceil(v.herd[kind] / 4)); for (let j = 0; j < n; j++, i++) { const a = i * 0.9 + v.id, d = 42 + (i % 3) * 8, px = v.x + Math.cos(a) * d + Math.sin(t * 0.3 + i) * 3, py = v.y + Math.sin(a) * d * 0.7 + 30; b.add(px, py, (kind === 'ayam' ? 7 : 12) * ks, 0, id[`h_${kind}${(t * 1.5 + i | 0) % 4 === 0 ? 1 : 0}`], Math.cos(t * 0.3 + i) > 0 ? 1 : -1, 0, 0, WHITE, 0); } }
    void r;
  }
  // hewan
  for (const a of S.animals) {
    if (!a.alive) continue; const f = moving && a.wait <= 0 ? (t * 6 + a.x * 0.1 | 0) & 1 : 0, sz = ANSZ[a.sp] * ks;
    if (a.sp === 'ikan') b.add(a.x, a.y, sz, -sz * 0.1, id.h_ikan, a.flip ? -1 : 1, 0, 0, rgba(210, 235, 255, 0), 0);
    else if (a.sp === 'burung') b.add(a.x, a.y, sz, 55 + Math.sin(t * 2 + a.tx) * 5, id['h_burung' + ((t * 7 + a.tx | 0) & 1)], a.flip ? -1 : 1, 0, 0, WHITE, 0);
    else b.add(a.x, a.y, sz, 0, id['h_' + a.sp + f], a.flip ? -1 : 1, 0, 0, WHITE, 0);
  }
  // manusia
  const era = has('mesin_uap') ? 3 : has('tenun') ? 2 : has('pakaian') ? 1 : 0, sz = 18 * ks, close = cam.zoom > 2.6;
  for (const h of S.alive) {
    const age = ageY(h), ag = age < 13 ? 0 : age > 58 ? 2 : 1, mv = moving && h._mv, f = mv ? (t * 7 + h.id | 0) & 1 : 0;
    const cloth = era === 0 ? LEAFC[h.id % 2] : era === 1 ? LEATHER[h.id % 3] : CLOTH_GL[h.id * 5 % CLOTH_GL.length];
    const s = sz * (age < 3 ? 0.62 : 1);
    b.add(h.x, h.y, s, mv && f ? s * 0.03 : 0, id[`m_${h.sex}${ag}${era}${f}`], h.flip ? -1 : 1, 0, 0, cloth, SKIN_GL[h.gen === 1 ? (h.sex === 'L' ? 1 : 2) : h.id * 7 % 6]);
    if (close && (S.alive.length < 70 || h.id % 4 === 0) && ACTS[h.task] && id[ACTS[h.task].icon] !== undefined) p.add(h.x, h.y + 0.5, s * 0.42, s * 1.02 + Math.sin(t * 2 + h.id) * s * 0.03, id[ACTS[h.task].icon], 1, 0, 0, rgba(255, 255, 255, 235), rgba(255, 0, 0, 0));
    if (h.sick) glow(h.x, h.y + 0.4, s * 0.9, s * 0.1, 120, 230, 80, 0.45);
  }
  // kendaraan
  if (has('roda')) villageLinks().forEach(([a, c], i) => {
    const dx = c.x - a.x, dy = c.y - a.y, L = Math.hypot(dx, dy), vs = viewDx(dx, dy) < 0 ? -1 : 1, go = (n, f, off, s, fl) => { const x = a.x + dx * f - dy / L * off, y = a.y + dy * f + dx / L * off; b.add(x, y + 3, s * ks, 0, id[n], fl * vs, 0, 0, WHITE, 0); if (night > 0.2 && has('mobil')) glow(x + fl * vs * 6 * ks * CAMV.c, y + 3 - fl * vs * 6 * ks * CAMV.s, 15 * ks, -4 * ks, 255, 240, 180, night * 0.7); return [x, y]; };
    if (has('kereta_api') && i % 2 === 0) { const f = (Math.sin(t * 0.22 + i) + 1) / 2, [x, y] = go('kereta', f, 12, 21, Math.cos(t * 0.22 + i) > 0 ? 1 : -1); if (Math.random() < dt * 5) part({ x, y, z: 13 * ks, vz: 10 * ks, s: 5 * ks, s1: 18 * ks, life: 1.6, cell: id.asap, c: [235, 235, 240], a: 0.5 }); }
    if (has('mobil')) for (let q = 0; q < 2; q++) go('mobil' + q, (t * 0.07 + i * 0.37 + q * 0.5) % 1, q ? 2 : -2, 13, 1);
    else if (has('gerobak') && i % 2) go('gerobak', (Math.sin(t * 0.12 + i) + 1) / 2, 0, 15, Math.cos(t * 0.12 + i) > 0 ? 1 : -1);
  });
  const lk = S.world.lake, R = W.R;
  if (has('perahu') && lk) { const a = -t * 0.1 + 2; b.add(lk.x + Math.cos(a) * lk.rx * 0.4, lk.y + Math.sin(a) * lk.ry * 0.4, 15 * ks, 0, id.perahu, viewDx(Math.sin(a) * lk.rx, -Math.cos(a) * lk.ry) > 0 ? 1 : -1, 0.6, 0, WHITE, 0); }
  if (has('kapal_layar') && lk) { const a = t * 0.13; b.add(lk.x + Math.cos(a) * lk.rx * 0.5, lk.y + Math.sin(a) * lk.ry * 0.5, 24 * ks, 0, id.layar, viewDx(-Math.sin(a) * lk.rx, Math.cos(a) * lk.ry) > 0 ? 1 : -1, 0.6, 0, WHITE, 0); }
  const fly = (x, y, s, z, n, fl, rot) => p.add(x, y, s, z, id[n], fl, 0, rot, rgba(255, 255, 255, 255), rgba(255, 0, 0, 0));
  if (has('pesawat')) { const f = (t * 0.045) % 1.5 - 0.25; fly(-R + f * 2 * R, -R * 0.3 + f * R * 0.6, 30 * ks, 230, 'pesawat', viewDx(2, 0.6) < 0 ? -1 : 1, 0.08); }
  if (has('satelit')) for (let i = 0; i < (has('internet') ? 3 : 1); i++) { const a = t * 0.17 + i * 2.1; fly(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.0, 26 * ks, 190, 'satelit', 1, a * 0.4); }
  if (has('roket')) { const cy = (t % 34) / 7; if (cy < 1) { const v = S.villages.find(x => x.alive); if (v) { const z = cy * cy * R * 1.7; fly(v.x + 60 * ks, v.y, 30 * ks, z, 'roket', 1, 0); glow(v.x + 60 * ks, v.y, 34 * ks, z - 20 * ks, 255, 170, 60, 0.95); if (Math.random() < dt * 30) part({ x: v.x + 60 * ks, y: v.y, z: z - 5 * ks, vz: -8 * ks, s: 9 * ks, s1: 30 * ks, life: 1.8, cell: id.asap, c: [240, 240, 245], a: 0.7 }); } } }
  // kunang-kunang malam di hutan & padang (hidup walau belum ada api)
  if (night > 0.25 && uSeaWarm()) for (let i = 0; i < 70; i++) { const f = S.flora[(i * 37) % S.flora.length]; const bl = Math.max(0, Math.sin(t * 1.7 + i * 2.4)); glow(f.x + Math.sin(t * 0.5 + i) * 16, f.y + Math.cos(t * 0.4 + i * 2) * 12, 6.5 * ks, 8, 190, 255, 110, bl * night * 0.8); }
  // partikel
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const q = G.parts[i]; q.t += dt; if (q.t < 0) continue; if (q.t >= q.life) { G.parts[i] = G.parts[G.parts.length - 1]; G.parts.pop(); continue; }
    q.vz += q.g * dt; q.x += q.vx * dt * CAMV.c; q.y += q.vy * dt - q.vx * dt * CAMV.s; // vx: gerak mendatar di layar
    q.z += q.vz * dt; const u = q.t / q.life, s = q.s1 == null ? q.s * Math.min(1, q.t * 5) : q.s + (q.s1 - q.s) * u, a = q.a * Math.min(1, (1 - u) * 2.2);
    p.add(q.x, q.y + 1, s, q.z - (q.s1 != null && q.add ? s * 0.45 : 0), q.cell, 1, 0, 0, rgba(q.c[0], q.c[1], q.c[2], a * 255 | 0), rgba(q.add ? 0 : 255, 0, 0, 0));
  }
  b.upload(); p.upload();
}
const ANSZ = { rusa: 18, kelinci: 9, babi: 14, kerbau: 20, kambing: 14, kuda: 20, ayam: 8, gajah: 30, serigala: 15, harimau: 18, beruang: 20, ikan: 10, burung: 11 };
const uSeaWarm = () => GLR.year % 1 < 0.7;

// Satu hari simulasi paling lama hanya 1 detik, jadi siang-malam di layar punya irama sendiri agar tidak berkedip.
function glClock(dt) {
  const G = GLR; if (!S.paused && !S.over) G.dayPh = (G.dayPh + dt / (G.dayPh > 0.22 && G.dayPh < 0.80 ? 125 : 58)) % 1;
  return G.dayPh * 24;
}
function glRender(realDt, sp, sc, sy, ox, oy) {
  const G = GLR, gl = G.gl, cv = G.cv, src = document.getElementById('cv');
  // resolusi menyesuaikan kemampuan perangkat
  const cw = Math.max(200, Math.round(src.width * G.scale)), ch = Math.max(200, Math.round(src.height * G.scale));
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const q = cw / src.width, V = [ox * q, oy * q, sc * q, sy * q];
  // musim & siang-malam visual dibatasi lajunya agar tidak berkedip pada kecepatan tinggi
  const real = S.day / YEAR_DAYS, rate = S.paused || S.over ? 0 : sp / (DAY * YEAR_DAYS);
  if (rate > 0.06) G.year += Math.min(rate, 0.045) * realDt; else { let d = (real - G.year) % 1; if (d < -0.5) d += 1; if (d > 0.5) d -= 1; G.year += d * Math.min(1, realDt * 2.5); if (G.year < 0) G.year += 1; }
  const yr = G.year % 1;
  const h24 = G.dayPh * 24, day = daylight(h24), night = 1 - day, sa = (h24 - 6) / 12 * Math.PI;
  const sunUp = Math.max(0, Math.sin(sa)), dusk = Math.max(0, 1 - Math.abs(day - 0.5) * 2) + Math.max(0, 0.45 - sunUp) * day * 0.6;
  let sun = [-Math.cos(sa) * 0.85, -0.42, 0.34 + sunUp * 0.75]; if (night > 0.6) sun = [0.4, -0.4, 0.8]; const sl = Math.hypot(...sun); sun = sun.map(v => v / sl);
  const w = VIS.weather, lp = (k, v, r) => { G[k] += (v - G[k]) * Math.min(1, realDt * r); };
  lp('cloud', w.cloud, 1.2); lp('rain', w.type === 'badai' ? 1 : w.type === 'hujan' ? 0.55 : 0, 4); lp('snowF', w.type === 'badai salju' ? 1 : w.type === 'salju' ? 0.55 : 0, 4);
  const win = clamp(Math.min((yr - 0.74) / 0.05, (1.0 - yr) / 0.045), 0, 1) || 0; lp('ground', win * (S.weather.temp < 2 || sp > DAY * 20 ? 1 : 0.75), 1.5);
  const ws = Math.min(60, 6 + w.windS * 2.6); G.wind[0] -= Math.cos(S.weather.windA) * ws * realDt; G.wind[1] -= Math.sin(S.weather.windA) * ws * realDt;
  const over = 1 - 0.42 * clamp((G.cloud - 0.55) / 0.45, 0, 1), mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sunC = mix3([0.13, 0.16, 0.26], mix3([0.98, 0.93, 0.80], [1.05, 0.58, 0.30], clamp(dusk, 0, 1)), day).map(v => v * over);
  const amb = mix3([0.31, 0.37, 0.56], mix3([0.36, 0.41, 0.50], [0.42, 0.32, 0.40], clamp(dusk, 0, 1)), day).map(v => v * (0.82 + 0.18 * over));
  const skyA = mix3([0.03, 0.04, 0.12], mix3(mix3([0.32, 0.60, 0.90], [0.55, 0.62, 0.70], 1 - over), [0.42, 0.34, 0.60], clamp(dusk, 0, 1)), day);
  const skyB = mix3([0.07, 0.07, 0.20], mix3(mix3([0.72, 0.88, 0.98], [0.70, 0.74, 0.79], 1 - over), [1.0, 0.62, 0.42], clamp(dusk, 0, 1)), day);
  const sea = [0, 1, 2, 3].map(i => { let d = Math.abs(yr * 4 - 0.5 - i); d = Math.min(d, 4 - d); return clamp(1.25 - d * 1.5, 0, 1); }), st = sea.reduce((a, b) => a + b) || 1; for (let i = 0; i < 4; i++) sea[i] /= st;

  // matahari & bulan tetap di dunia; saat kamera berputar mereka ikut bergeser, dan hilang bila ada di belakang kita
  const C = [CAMV.c, CAMV.s, CAMV.tl, CAMV.vz], behind = -(-Math.cos(sa) * 0.85 * CAMV.s - 0.42 * CAMV.c), side = viewDx(-Math.cos(sa) * 0.85, -0.42), vis = v => clamp(v * 3 + 0.6, 0, 1);
  // data yang jarang berubah
  G.tTree = (G.tTree || 0) - realDt;
  const tk = Math.floor(yr * 60); if ((S.floraDirty || G.treeSea !== tk) && G.tTree <= 0) { glTrees(G.year); glDecals(G.year); G.treeSea = tk; G.tTree = 0.35; S.floraDirty = false; G.techN = S.tech.size; }
  if (G.techN !== S.tech.size || G.vilN !== VIS.linkKey) { glDecals(G.year); G.techN = S.tech.size; G.vilN = VIS.linkKey; }
  const k = pxr() / sc, zf = clamp(Math.pow(cam.zoom, 0.62), 0.8, 4.6);
  const fx = S.fx || []; if (fx.length) { const big = fx.filter(e => e.t === 'temu' || e.t === 'desa' || e.t === 'kuasa'); for (const e of big.slice(-1).concat(fx.filter(e => e.t !== 'temu' && e.t !== 'desa' && e.t !== 'kuasa').slice(0, 5))) burst(e, k * zf); fx.length = 0; }
  glEntities(k, zf, realDt, night, !S.paused && !S.over);

  // ---- gambar ----
  gl.viewport(0, 0, cw, ch);
  [G.tex.h, G.tex.mask, G.tex.water, G.tex.noise, G.tex.atlas].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.disable(gl.BLEND);
  const T = VIS.t % 4000, RS2 = W.R; let P = G.pw, u = P.u; gl.useProgram(P.p); gl.bindVertexArray(G.vaoE);
  gl.uniform4f(u.uView, ...V); gl.uniform2f(u.uRes, cw, ch); gl.uniform2f(u.uWind, ...G.wind); gl.uniform2f(u.uFall, ...G.fall); gl.uniform3f(u.uSun, ...sun); gl.uniform3f(u.uSunC, ...sunC); gl.uniform3f(u.uAmb, ...amb); gl.uniform3f(u.uSkyA, ...skyA); gl.uniform3f(u.uSkyB, ...skyB);
  gl.uniform4f(u.uCam, ...C); gl.uniform1f(u.uMaxE, G.maxE); gl.uniform1f(u.uYaw, cam.yaw / 57.2958);
  gl.uniform3f(u.uSunP, side * RS2 * 1.5, 330 - sunUp * RS2 * 1.32 + (0.8 - CAMV.tl) * RS2 * 0.4, day * vis(behind)); gl.uniform3f(u.uMoonP, viewDx(Math.cos(sa) * 0.85, -0.42) * RS2 * 1.45, 330 + Math.min(0, Math.sin(sa)) * RS2 * 1.3 + (0.8 - CAMV.tl) * RS2 * 0.4, clamp(night * 1.3, 0, 1) * vis(0.42 * CAMV.c - Math.cos(sa) * 0.85 * CAMV.s));
  gl.uniform4f(u.uSea, ...sea); gl.uniform1f(u.uT, T); gl.uniform1f(u.uSnow, G.ground); gl.uniform1f(u.uDry, S.drought > 0 ? 1 : 0); gl.uniform1f(u.uCloud, G.cloud); gl.uniform1f(u.uDay, day); gl.uniform1f(u.uR, RS2); gl.uniform1f(u.uSteps, (G.scale < 0.66 ? 10 : 18) * clamp(CAMV.vz / CAMV.tl * 0.8, 0.8, 2.6)); gl.uniform1f(u.uWet, Math.max(G.rain, 0));
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  P = G.ps; u = P.u; gl.useProgram(P.p); gl.depthFunc(gl.LEQUAL); gl.uniform4f(u.uCam, ...C);
  gl.uniform4f(u.uView, ...V); gl.uniform2f(u.uRes, cw, ch); gl.uniform3f(u.uSun, ...sun); gl.uniform1f(u.uT, T); gl.uniform1f(u.uR, RS2); gl.uniform1f(u.uWindS, w.windS); gl.uniform1f(u.uShadow, (0.12 + 0.24 * day) * over);
  gl.uniform3f(u.uLight, ...amb.map((v, i) => v + sunC[i] * 0.68));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.uniform1i(u.uMode, 1); G.bDecal.draw();
  gl.uniform1i(u.uMode, 2); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); G.bTree.draw(); G.bDyn.draw(); gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.uniform1i(u.uMode, 0); G.bTree.draw(); G.bDyn.draw(); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1i(u.uMode, 3); gl.disable(gl.DEPTH_TEST); G.bPart.draw();

  P = G.po; u = P.u; gl.useProgram(P.p); gl.bindVertexArray(G.vaoE); gl.uniform4f(u.uCam, ...C);
  gl.uniform4f(u.uView, ...V); gl.uniform2f(u.uRes, cw, ch); gl.uniform2f(u.uWind, ...G.wind); gl.uniform3f(u.uAmb, ...amb); gl.uniform3f(u.uSunC, ...sunC); gl.uniform1f(u.uR, RS2); gl.uniform1f(u.uCloud, G.cloud); gl.uniform1f(u.uFade, clamp(1.15 - cam.zoom * 0.28, 0, 0.9)); gl.uniform1f(u.uRain, G.rain); gl.uniform1f(u.uSnowF, G.snowF); gl.uniform1f(u.uT, T); gl.uniform1f(u.uDay, day); gl.uniform1f(u.uFlash, VIS.flash); gl.uniform1f(u.uLean, clamp(Math.cos(S.weather.windA) * w.windS * 0.02, -0.35, 0.35));
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  G.night = night;
}

// Turunkan resolusi bila GPU yang kewalahan (bukan CPU), naikkan lagi bila longgar.
function glTune(rafMs, cpuMs) {
  const G = GLR; if (!G.ok || document.hidden || rafMs > 250) return;
  if (rafMs > 27 && cpuMs < 12) { G.fast = 0; if (++G.slow > 45 && G.scale > 0.5) { G.scale = Math.max(0.5, G.scale - 0.12); G.slow = 0; G.cap = G.scale; } }
  else { G.slow = Math.max(0, G.slow - 1); if (rafMs < 18 && ++G.fast > 900 && G.scale < Math.min(1, (G.cap || 1) + 0.06)) { G.scale = Math.min(1, G.scale + 0.06); G.fast = 0; } }
}
