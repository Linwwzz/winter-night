import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, Group, LinearFilter,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer
} from "three";
import {addParcels} from "./parcels.js";
import {createSleigh} from "./sleigh.js";

const circle=Math.PI*2;
const pearl=[1,.89,.68], white=[1,.99,.94], gold=[1,.61,.17];
const ruby=[.98,.03,.07], emerald=[.10,.88,.45], jade=[.035,.39,.19];

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function heart(t) {
  return [2.82*Math.sin(t)**3, .178*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)+2.62)];
}

function giftPoint(i,kind,u,v,t) {
  // Gold ribbon loops, split tails and centre knot above the lid.
  if (kind>=3 && kind<=5) {
    const side=i%2 ? 1 : -1;
    if (t<.13) return [.245*u,1.75+.19*v,.22*Math.sin(i)];
    if (t<.35) {
      const s=(1+u)*.5;
      return [side*(1.28*s+.22*v),1.6+.13*Math.sin(s*Math.PI),s*(1.81+.19*Math.abs(v))];
    }
    const a=u*Math.PI, arc=.5+.5*Math.cos(a);
    return [side*(.12+1.22*arc),1.74+.68*arc+.39*Math.sin(a)+.045*v,.25*v+side*.17*arc];
  }
  // Evenly spaced sparks around the two lips of the lid and the foot of the box.
  const trim=kind===6, silk=kind===2;
  const lid=trim ? i<22700 : t<.25;
  const r=(lid ? 2.16 : 1.83)+(silk || trim ? .02 : 0);
  if (!trim && t>(silk ? .77 : .87)) {
    const x=silk ? .255*u : 2.16*u;
    const y=silk ? 1.54 : 1.5;
    return i%2 ? [x,y,2.16*v] : [2.16*v,y,x];
  }
  const along=i<21700 ? (i-20500)/1200 : lid ? (i-21700)/1000 : (i-22700)/500;
  const x=trim ? (along*2-1)*r : silk ? .255*u : u*r;
  const y=trim ? (i<21700 ? .81 : lid ? 1.48 : -2.1)+v*.014 : lid ? 1.145+.335*v : -.83+1.27*v;
  return i%4===0 ? [x,y,r] : i%4===1 ? [r,y,x] : i%4===2 ? [x,y,-r] : [-r,y,x];
}

function makeParticles() {
  const rng=seededRandom(1209);
  const signed=()=>rng()*2-1;
  const choose=items=>items[Math.floor(rng()*items.length)];
  const count=23500;
  const data={
    position:new Float32Array(count*3), aCloud:new Float32Array(count*3),
    aHeart:new Float32Array(count*4), aGift:new Float32Array(count*3),
    aColor:new Float32Array(count*3), aStyle:new Float32Array(count*4)
  };
  for (let i=0;i<count;i++) {
    const h=1-Math.pow(rng(),.62);
    const angle=rng()*circle;
    const radius=(.052+1.77*(1-h))*(.98+.055*Math.sin(7*h*circle+angle*.45))*(.23+.78*Math.sqrt(rng()));
    let x=radius*Math.cos(angle), z=radius*Math.sin(angle), y=-2.30+h*4.89;
    let color=choose([white,white,pearl,gold,emerald,emerald,jade,jade,ruby]);
    let size=1.1+rng()**2*3.7, power=.27+rng()*.65, kind=0;
    if(i>=23200) {
      kind=7; size=i%13===0 ? 13 : 2.7; power=.26+rng()*.45;
      color=choose([white,gold,pearl]);
    } else if(i>=20500) {
      kind=6; size=1.7+rng()*4.4; power=.46+rng()*.42;
      color=choose([gold,pearl,white]);
    } else if(i<720) {
      kind=1;
      color=choose([pearl,pearl,white,white,[1,.72,.42]]);
      size=6+rng()**3*24;
      power=.86+rng()*.63;
    } else if(i>=16100 && i<19000) {
      const t=(i-16100)/2900;
      const phase=t*circle*5.44;
      const r=(1-t)*2.05+.055;
      const spread=.013+.060*rng()**3;
      x=r*Math.cos(phase)+signed()*spread;
      z=r*Math.sin(phase)+signed()*spread;
      y=-2.26+4.93*t+signed()*spread;
      kind=2;
      color=choose([pearl,gold,gold,[1,.74,.33]]);
      size=i%13===0 ? 14 : 2+rng()*3;
      power=.84;
    } else if(i>=19000 && i<19400) {
      const j=i%10;
      const a=Math.PI/2+j*Math.PI/5, b=a+Math.PI/5;
      const p=j%2 ? .145 : .325, q=j%2 ? .325 : .145;
      const t=rng(), fill=rng()<.90 ? .94+rng()*.12 : Math.sqrt(rng());
      x=(Math.cos(a)*p*(1-t)+Math.cos(b)*q*t)*fill;
      y=2.91+(Math.sin(a)*p*(1-t)+Math.sin(b)*q*t)*fill;
      z=signed()*.042;
      kind=3; color=pearl; size=1.8+rng()*3.6; power=.85;
      if(i===19000) { x=z=0; y=2.91; size=163; kind=4; power=1.05; }
    } else if(i>=19400) {
      const r=i<19700 ? 2.04 : .26+1.92*Math.sqrt(rng());
      x=r*Math.cos(angle); z=r*Math.sin(angle); y=-2.58+signed()*.04;
      size=1+rng()*2.6; power=.28+rng()*.43; color=choose([pearl,gold]); kind=5;
    }
    data.position.set([x,y,z],i*3);
    data.aColor.set(color,i*3);
    data.aStyle.set([size,power,rng()*circle,kind],i*4);

    const spread=.1+.9*Math.cbrt(rng()), dy=signed(), az=rng()*circle;
    const hr=Math.sqrt(1-dy*dy)*spread;
    data.aCloud.set([Math.cos(az)*hr,dy*spread,Math.sin(az)*hr],i*3);
    // Sample more of the lobes and less of the two narrow cusps.
    const t=Math.acos(signed())*(i%2 ? 1 : -1);
    const [hx,hy]=heart(t);
    const band=rng(), blur=kind===2 || kind===6 ? .006+.08*band**4 : .025+.075*band;
    data.aHeart.set([hx+signed()*blur,hy+signed()*blur,signed(),t],i*4);

    const v=signed();
    if (i>=720 && i<2640) {
      // Reserve three trails from the existing particle budget. Store lane, age and jitter.
      const j=i-720;
      data.aStyle[i*4+3]=8;
      data.aGift.set([Math.floor(j/640),(j%640)/640,v],i*3);
    } else {
      data.aGift.set(giftPoint(i,kind,angle/Math.PI-1,v,rng()),i*3);
    }
  }
  return data;
}

// Bake the bright bulb, soft halo and diffraction spikes once.
function lightTexture() {
  const side=96, pixels=new Uint8Array(side*side*4);
  for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
    const dx=Math.abs((x+.5)/side-.5), dy=Math.abs((y+.5)/side-.5);
    const r=Math.hypot(dx,dy), edge=Math.max(0,1-4*r*r);
    const index=(y*side+x)*4;
    pixels[index]=255*Math.exp(-r*r*23)*edge;
    pixels[index+1]=255*Math.min(1,Math.exp(-((r/.138)**6))+.46*Math.exp(-r*6.2)*edge);
    pixels[index+2]=255*Math.exp(-Math.min(dx,dy)*(38+530*Math.max(dx,dy)))*edge*edge;
    pixels[index+3]=255*Math.exp(-r*r*15)*edge;
  }
  const tex=new DataTexture(pixels,side,side);
  tex.magFilter=tex.minFilter=LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const vertex=`
  uniform vec4 uMix;
  uniform vec3 uScale;
  uniform vec2 uHeartScale;
  uniform float uTime, uPixel, uTurn, uSpin, uStretch, uTilt, uSweep, uPulse, uBeat, uBloom, uAlbum;
  attribute vec3 aCloud,aGift,aColor;
  attribute vec4 aStyle,aHeart;
  varying vec3 vColor;
  varying float vPower, vFlare, vAngle;
  flat varying float vKind;
  mat2 rotation(float a) {
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  vec3 treePosition(float kind,float wave) {
    vec3 p=position;
    if (kind==3. || kind==4.) p.xz=rotation(.36*sin(uTime*.92))*p.xz;
    else {
      float flutter=kind<2. ? .18*sin(wave+aStyle.z) : 0.;
      p.xz=rotation(uTurn+flutter)*p.xz;
      if(kind<2.) p.y+=.058*sin(wave+aStyle.z);
      if(kind==5.) {
        float ring=fract(uTime*.48+aStyle.z*.31831);
        p.xz*=.91+.31*ring;
        p.y+=.085*sin(ring*6.283);
      }
    }
    return p*uScale.x;
  }
  vec3 cloudPosition() {
    vec3 sky=aCloud;
    sky.xz=rotation(uSpin)*sky.xz;
    sky.yz=rotation(uTilt+.1*sin(uTime*.43))*sky.yz;
    sky.xy=rotation(.062*uTime+.21*uAlbum)*sky.xy*(1.+.22*uAlbum);
    return sky*vec3(6.4*uStretch,6.4,12.6);
  }
  vec3 giftPosition(float kind, out vec3 tint, out float light) {
    vec3 p=aGift;
    bool bow=kind>=3. && kind<=5.;
    vec3 normal=abs(p.x)>abs(p.z) ? vec3(sign(p.x),0.,0.) : vec3(0.,0.,sign(p.z));
    if(p.y>1.495) normal=vec3(0.,1.,0.);
    vec3 eye=normalize(mat3(modelViewMatrix)*normal);
    float facing=bow ? 1. : smoothstep(.02,.32,eye.z);
    float lit=.6+.4*dot(eye,vec3(.55,.6,.58));
    float sweep=pow(.5+.5*cos(2.8*p.y+1.5*(p.x+p.z)-uTime*3.1),9.);
    if(kind>=2. || (p.y<1.495 && min(abs(p.x),abs(p.z))<.235)) {
      tint=mix(vec3(1.,.43,.045),vec3(1.,.88,.42),sweep);
      light=(.018+facing)*(1.01+1.44*sweep);
      if (bow) p.y+=.05*sin(uTime*2.6+3.*p.x);
      if (kind==6.) light*=1.65;
    } else {
      tint=mix(vec3(.006,.082,1.),vec3(.07,.52,1.),sweep);
      if(p.y>.76) tint=mix(tint,vec3(.025,.30,1.),.38);
      if(kind==1. && aStyle.z<1.4) tint=vec3(1.,.63,.24);
      light=(.045+facing)*(.42+1.5*lit*lit+.81*sweep);
      if(abs(abs(p.x)-abs(p.z))<.06) light*=1.75;
      if(p.y>.76 && p.y<1.495) light*=1.55;
      if(p.y<.45) light*=1.-.62*smoothstep(.22,.45,p.y);
    }
    if(p.y>.76) p.y+=.042*sin(2.1*uTime);
    return p+(kind==6. ? .005 : .019)*aCloud*sin(uTime*2.+aStyle.z);
  }
  vec3 heartPosition(float kind, out vec3 tint, out float shine) {
    float t=aHeart.w;
    float phase=4.*t-2.2*uTime;
    float r=sqrt(.5+.5*aHeart.z);
    vec2 edge=aHeart.xy;
    float z=sign(aCloud.z)*(.36+.64*abs(aCloud.z))*2.1*sqrt(max(0.,1.-r*r));
    float wave=abs(r-3.1*uBeat);
    float echo=abs(r-3.1*(uBeat-.24));
    float ripple=1.-smoothstep(.0,.22,min(wave,echo*1.45));
    float rose=.5+.5*sin(t*2.+r*4.-uTime+aCloud.x);
    tint=mix(vec3(1.,.022,.11),vec3(.92,.09,.76),rose);
    tint=mix(tint,vec3(1.,.63,.32),.84*ripple);
    shine=.68+.86*r*r+2.3*ripple;
    if (kind==2. || kind==6.) {
      // Two threads of light weave in and out of the heart's surface.
      float twist=phase+(kind==2. ? 0. : 3.14159);
      float chase=pow(.5+.5*cos(3.*t-3.1*uTime),12.);
      r=.955+.055*sin(twist)+aHeart.z*(.003+.042*aCloud.x*aCloud.x);
      z=.39*cos(twist)+.13*aCloud.z;
      tint=kind==2. ? vec3(1.,.6,.19) : vec3(1.,.085,.38);
      tint=mix(tint,vec3(1.,.88,.64),chase*.86);
      shine=1.14+.45*cos(twist)+1.85*chase;
    } else if((kind>=3. && kind<6.) || (kind==0. && aStyle.z<.9)) {
      // A continuous drift between pulses, with wider arcs along the long screen axis.
      float age=fract(uBeat+(kind==0. ? aHeart.z : .19*aHeart.z));
      float travel=age*(.72+1.58*abs(aCloud.y));
      vec2 spread=clamp(vec2(uStretch,1./uStretch),vec2(1.),vec2(2.4));
      edge=rotation(age*.55*aCloud.x)*edge*(.97+travel*spread);
      edge+=age*vec2(aCloud.x,aCloud.z)*2.25*spread;
      r=1.;
      z=aCloud.z*(.44+3.6*age);
      tint=mix(vec3(1.,.07,.26),vec3(1.,.77,.32),.5+.5*aHeart.z);
      shine=3.7*smoothstep(.0,.08,age)*(1.-smoothstep(.36,1.,age));
    } else {
      r+=.035*sin(phase+4.*r)+.015*ripple;
      if(kind==1.) tint=mix(vec3(1.,.29,.46),vec3(1.,.95,.66),.58+.42*aCloud.y);
    }
    return vec3(edge*r*uHeartScale,z*uHeartScale.x)*uPulse;
  }
  // Sample the path at earlier times to form a continuous, tapering wake.
  vec3 cometPosition(vec4 w) {
    float phase=2.094395*aGift.x;
    float age=aGift.y;
    vec3 p=vec3(0.);
    if(w.x>0.) {
      float h=fract(aGift.x/3.+uTime*.13-age*.27);
      float a=h*18.+uTurn*1.25-age*.63;
      float r=2.34*(1.-h)+.23;
      p+=vec3(r*cos(a),5.25*h-2.52,r*sin(a))*uScale.x*w.x;
    }
    if(w.y>0.) {
      float a=phase+uTime*.64+uSpin*.54-age*2.9;
      float r=2.65+.6*sin(2.*a+.42*uTime);
      p+=vec3(r*uStretch*cos(a),2.24*sin(a)+.42*cos(2.*a+uTime*.38),3.1*sin(2.*a+phase))*w.y;
    }
    if(w.w>0.) {
      float a=phase+uTime*1.04-age*2.65;
      p+=vec3(3.06*cos(a),2.86*sin(a),1.18*sin(2.*a+phase))*uScale.z*w.w;
    }
    if(w.z>0.) {
      float a=phase+uTime*1.16-age*2.17;
      a+=.23*sin(2.*a);
      float s=sin(a);
      vec2 edge=vec2(2.82*s*s*s,.178*(13.*cos(a)-5.*cos(a*2.)-2.*cos(a*3.)-cos(a*4.)+2.62));
      float twist=3.*a-uTime*1.65;
      p+=vec3(edge*uHeartScale*uPulse*(1.055+.066*sin(twist)),.72*uHeartScale.x*cos(twist))*w.z;
    }
    return p+aCloud*(.016+age*age*.34)*(.25+abs(aGift.z));
  }
  void main() {
    float kind=aStyle.w;
    float wave=position.y*2.4-uTime*1.9;
    float sparkle=.5+.5*sin(uTime*(1.4+mod(aStyle.z,3.6))+aStyle.z*8.);
    float flash=pow(sparkle,5.);
    float motion=(1.-dot(uMix,uMix))*uSweep;
    vec4 w=uMix;
    if(motion>.0) {
      float delay=.62*sin(aStyle.z*5.);
      w+=w*(vec4(0.,1.,0.,0.)-w.y)*delay;
    }
    vec3 p=vec3(0.);
    vec3 heartColor=vec3(0.);
    float heartLight=1.;
    vec3 gift=vec3(0.);
    float giftLight=1.;
    if (kind==8.) p=cometPosition(w);
    else {
      if (w.x>0.) p+=treePosition(kind,wave)*w.x;
      if (w.y>0.) p+=cloudPosition()*w.y;
      if (w.z>0.) p+=heartPosition(kind,heartColor,heartLight)*w.z;
      if (w.w>0.) p+=giftPosition(kind,gift,giftLight)*w.w*uScale.z;
    }
    if (motion>.0) {
      p.xz=rotation(motion*(1.46+.59*sin(aStyle.z)))*p.xz;
      p.y+=motion*.92*sin(aStyle.z+p.x);
      p+=motion*aCloud*(kind==8. ? 3.8 : 1.);
    }

    float reveal=uSweep>.0 ? smoothstep(.0,1.2,uTime+.09) : 1.;
    if (kind==7.) {
      p=aCloud*vec3(5.7*uStretch,6.,6.);
      p.xy+=vec2(.43*sin(aStyle.z+uTime*.34),.62*cos(uTime*.29+position.y));
    }
    else p+=aCloud*(1.-reveal)*2.7;
    vec4 view=modelViewMatrix*vec4(p,1.);
    if(kind==7.) view=mix(view,viewMatrix*vec4(p,1.),uMix.w);
    // Send sparks out from the rotating surface, reaching both ends of a wide or tall view.
    float drift=kind==0. && aStyle.z<1.58 ? w.x+w.w : 0.;
    float age=fract(uBeat+aHeart.z);
    if(drift>0.) {
      vec2 ray=normalize(mix(aCloud.xy,p.xy,w.w)+vec2(.0001));
      ray=rotation(age*(.55+.42*aCloud.z))*ray;
      view.z+=drift*age*(2.+4.*aCloud.z);
      view.xy=mix(view.xy,ray*vec2(uStretch,1.)*(-view.z*.43),drift*age*(.7+.3*age));
    }
    // In camera space the burst reaches the corners on both tall and wide screens.
    float burst=0.;
    if (uBloom>0. && kind!=7.) {
      float seed=aStyle.z/6.2831853;
      burst=smoothstep(.25*seed,1.,uBloom);
      vec2 ray=rotation(uTime*.86+3.*seed)*normalize(aCloud.xy+vec2(.0001));
      float radius=1.58*sqrt(seed);
      view.z=mix(view.z,-15.+5.*aCloud.z,burst);
      view.xy=mix(view.xy,ray*radius*vec2(uStretch,1.)*(-view.z*.24),burst);
    }
    float depth=clamp(15./-view.z,.48,4.8);
    float front=smoothstep(-1.6,1.45,view.z+15.);
    float dim=.26+.80*front+.59*flash;
    float size=aStyle.x;
    vec3 starlight=mix(vec3(.39,.63,1.),vec3(1.,.69,.29),.55+.45*sin(aStyle.z*2.1));
    if (kind==1.) starlight=mix(vec3(1.,.28,.49),vec3(1.,.76,.3),.62+.38*sin(aStyle.z));
    vColor=aColor*w.x+starlight*w.y+heartColor*w.z+gift*w.w;
    vPower=aStyle.y*dim;
    vKind=kind;
    vAngle=aStyle.z+uTime*.23;
    vFlare=0.;
    if(kind==8.) {
      float tail=1.-aGift.y;
      float tip=step(aGift.y,.001);
      vec3 hue=aGift.x<.5 ? vec3(1.,.49,.065) : (aGift.x<1.5 ? vec3(.025,.98,.94) : vec3(1.,.035,.23));
      hue=mix(hue,vec3(.42,.17,1.),w.y*step(1.5,aGift.x));
      hue=mix(hue,vec3(1.,.065,.55),w.z*step(.5,aGift.x)*step(aGift.x,1.5));
      hue=mix(hue,vec3(.06,.48,1.),w.w*step(.5,aGift.x));
      vColor=mix(hue,vec3(1.,.94,.74),pow(tail,17.)*.76);
      vKind=tip;
      vFlare=tip*2.25;
      size=mix(1.9+tail*3.1+flash*4.,88.,tip);
      vPower=(.24+1.44*front)*tail*(.62+1.25*flash);
      if(aGift.y>.001 && aGift.y<.004) {size=119.; vPower=.15+.25*front; vColor=hue;}
      float height=fract(aGift.x/3.+uTime*.13-aGift.y*.27);
      vPower*=mix(1.,smoothstep(.0,.03,min(height,1.-height)),w.x)*(1.-.86*uAlbum);
    } else if(kind==7.) {
      vColor=mix(aColor,vec3(1.,.27,.48),w.z*.58);
      vPower*=.64+1.35*flash;
      size*=1.25+flash;
      vFlare=flash;
    } else if(kind==6.) {
      size*=.79+w.y*(.82+1.23*flash);
      vPower*=.85+flash;
      vFlare=flash*w.y*.8;
    } else if(kind==4.) {
      size*=smoothstep(.52,.92,w.x);
      vPower=aStyle.y*smoothstep(.5,.94,w.x)*(.88+.19*sin(uTime*2.));
      vAngle=0.;
    } else if(kind==1.) {
      vFlare=(.74+1.1*flash)*step(10.,size);
      size*=.72+.52*flash+w.y*.85-.24*w.z-.15*w.w;
      vPower*=.96+.49*flash;
    } else {
      if(kind>=2.) size=mix(1.55+sparkle*1.45,size,w.x);
      if(kind==2.) vPower*=1.+w.x*(1.12*front-.55+.25*sin(wave*2.));
      if(kind==0.) size*=1.32+.24*w.w+.10*w.x;
      if(kind>=3. && kind<6.) size*=1.+.77*w.w+.74*w.z;
      if(kind==3.) vPower+=w.x*.74;
      size*=(1.+.35*flash)*(1.-.19*w.y);
      vPower*=1.-.24*w.y+.18*w.w;
    }
    if(kind==0. && w.x>0.) {
      float sweep=pow(.5+.5*cos(4.*position.y-3.25*uTime+aCloud.x),7.);
      vec3 gleam=mix(vec3(.01,1.,.7),vec3(1.,.05,.22),smoothstep(.35,.63,aCloud.y));
      vColor=mix(vColor,gleam,.88*sweep*w.x);
      vPower*=1.+w.x*sweep*(.56+front);
    }
    if(kind==2. && w.x>0.) {
      float path=position.y*3.1*w.x;
      float chase=pow(.5+.5*cos(path-uTime*3.8),9.);
      float gold=w.x;
      vColor=mix(vColor,vec3(1.,.58+.32*chase,.16+.36*chase),gold);
      size*=1.+gold*(.16+.45*chase);
      vPower*=1.+gold*(.08+.71*chase);
    }
    if(w.z>0. && kind<7. && kind!=4.) {
      size*=1.+w.z*(kind==2. ? .86 : kind==6. ? .34 : .17);
      vPower*=mix(1.,heartLight*(1.+3.6*max(0.,uPulse-1.)),w.z);
    }
    // Soft, sparse halos share the existing sprite draw call with the sparks.
    if((kind==2. || kind==6.) && aStyle.z<.38) {
      float halo=1.-w.y;
      size=mix(size,52.+36.*flash,halo);
      vPower=mix(vPower,(.033+.036*flash)*heartLight,halo);
      vFlare*=w.y;
    }
    if(kind==1. && aStyle.x>27.) {
      float star=flash*(1.-w.y);
      size+=24.*star;
      vColor=mix(vColor,vec3(1.,.91,.71),star);
      vFlare+=star*.7;
      vPower*=1.-.42*star;
    }
    if(kind<7. && w.w>0.) {
      size*=1.+w.w*(.56*(depth-1.)+(kind==2. ? .75 : kind==6. ? .74 : .09));
      vPower*=mix(1.,giftLight,w.w);
      if(kind==0. && aStyle.z>5.37) {
        size+=w.w*21.;
        vPower*=1.-.85*w.w;
      }
    }
    if(drift>0.) {
      vec3 ember=mix(vec3(.04,1.,.69),vec3(.06,.42,1.),w.w);
      vec3 glow=mix(ember,vec3(1.,.64,.16),smoothstep(-.4,.16,aCloud.z));
      vColor=mix(vColor,mix(glow,vec3(1.,.91,.63),flash),drift);
      vPower=mix(vPower,(1.45+1.9*flash)*smoothstep(.0,.08,age)*(1.-smoothstep(.57,1.,age)),drift);
      size*=1.+drift*(.13+.65*flash);
    }
    if(burst>0.) {
      vec3 tint=mix(vec3(.04,.96,.69),vec3(.035,.35,1.),smoothstep(.0,.45,uMix.w));
      tint=mix(tint,vec3(1.,.05,.15),smoothstep(.0,.45,uMix.z));
      vec3 spark=mix(tint,vec3(1.,.83,.44),.5+.5*sin(aStyle.z*7.+uTime*3.));
      vColor=mix(vColor,spark,burst);
      vPower=mix(vPower,aStyle.y*(.85+flash),burst);
      size=mix(size,kind==1. ? aStyle.x*1.55 : min(12.,aStyle.x*1.85),burst);
    }
    vPower*=1.+motion*.98;
    vPower*=.18+.82*reveal;
    // Compensate for the wider spacing of the star field on landscape screens.
    size*=1.+.20*smoothstep(.8,1.8,uStretch)*max(w.y,burst);
    gl_PointSize=max(1.,size*uPixel*depth);
    gl_Position=projectionMatrix*view;
  }`;

const glow=`
  uniform sampler2D uLight;
  varying vec3 vColor;
  varying float vPower, vFlare, vAngle;
  flat varying float vKind;
  void main() {
    vec2 uv=gl_PointCoord;
    if (vFlare>0.) {
      float s=sin(vAngle),c=cos(vAngle);
      uv=mat2(c,s,-s,c)*(uv-.5)+.5;
    }
    vec4 light=texture2D(uLight,uv);
    float value=light.r;
    if(vKind==1.) value=(.27*light.g+.28*light.a)/(1.+vFlare*.44)+light.b*vFlare;
    if(vKind==6. || vKind==7.) value+=light.b*vFlare;
    if(vKind==4.) value=.68*light.a+.85*light.b;
    gl_FragColor=vec4(vColor,value*vPower);
  }`;

export function createParticles(container,motion) {
  const renderer=new WebGLRenderer({alpha:true,antialias:false,powerPreference:"high-performance"});
  renderer.setClearColor(0x000000,0);
  renderer.domElement.setAttribute("aria-hidden","true");
  container.append(renderer.domElement);
  const scene=new Scene(), group=new Group();
  scene.add(group);
  const half=3.6, cameraDistance=15;
  const camera=new PerspectiveCamera(2*Math.atan(half/cameraDistance)*180/Math.PI,1,1,40);
  camera.position.z=cameraDistance;
  camera.updateMatrixWorld();
  const input=makeParticles();
  const geometry=new BufferGeometry();
  for (const [name,values] of Object.entries(input)) {
    geometry.setAttribute(name,new BufferAttribute(values,name==="aStyle" || name==="aHeart" ? 4 : 3));
  }
  const weights=new Vector4(1,0,0,0), origin=weights.clone(), target=weights.clone();
  const scale=new Vector3(1,1,1), heartScale=new Vector2();
  const uniforms={
    uMix:{value:weights},uTime:{value:0},uPixel:{value:1},uTurn:{value:.3},uTilt:{value:0},uAlbum:{value:0},
    uSpin:{value:0},uSweep:{value:1},uScale:{value:scale},uStretch:{value:1},
    uPulse:{value:1},uBeat:{value:0},uBloom:{value:0},uHeartScale:{value:heartScale},uLight:{value:lightTexture()}
  };
  const lights=new Points(geometry,new ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:glow,
    transparent:true,depthWrite:false,blending:AdditiveBlending
  }));
  lights.frustumCulled=false;
  lights.renderOrder=1;
  group.add(lights);
  const animateParcels=addParcels(group);
  const drawSleigh=createSleigh(document.getElementById("sleigh-sky"));
  let turn=.3, spin=.3, velocity=0, previous=0, nextFrame=0;
  let palmTargetX=0, palmTargetY=0, palmX=0, palmY=0;
  let targetZoom=1, palmZoom=1, zoom=1, basePixel=1;
  let pixelsPerUnit=1, width=0, height=0, resolution=1, maxResolution=1, frameCount=0, lateFrames=0;
  const desktop=matchMedia("(min-width:761px)");
  const heartPhotos=container.parentNode.querySelector(".heart-photos");
  const projection=new Vector3();
  let thumbnails=[];
  let transitionStart=0, transitionDuration=0;
  let albumOpen=false;
  function placeThumbnails(time) {
    const n=thumbnails.length;
    const {x:tree,y:sky,z:love,w:ring}=weights;
    // Keep photos in the same perspective and motion as the light particles.
    thumbnails.forEach((img,i)=>{
      const offset=i/n, a=offset*circle, angle=i*2.4+turn;
      const h=n>8 ? .055+.695*(i+.5)/n : .10+.60*((i*.618+.33)%1);
      const r=(1-h)*1.9+.20;
      const wave=Math.sin(time*1.3+i*4);
      // Space larger albums out on both sides of the heart's two cusps.
      const halfCount=Math.floor(n/2);
      const arc=i<halfCount ? Math.PI*i/halfCount : Math.PI*(1+(i-halfCount)/(n-halfCount));
      const [hx,hy]=heart(n>8 ? arc+.23*Math.sin(2*arc) : a);
      const spread=.30+.57*Math.sqrt(offset);
      const phase=i*2.4+spin*.63+palmX*.68;
      const xa=Math.cos(phase)*spread, ya=Math.sin(phase)*spread;
      const ringAngle=a+Math.PI/n+.14*Math.sin(time*.82);
      const clearance=Math.max(0,Math.sin(ringAngle))**4;
      const depth=Math.sin(i*2.4+spin+palmX*.81)*3.65;
      projection.set(
        tree*r*Math.cos(angle)*scale.x+sky*xa*width/pixelsPerUnit*.41+love*hx*uniforms.uPulse.value*heartScale.x+ring*2.93*Math.cos(ringAngle)*(1+clearance)*scale.z,
        tree*(4.87*h-2.3)*scale.x+sky*ya*2.74+love*hy*uniforms.uPulse.value*heartScale.y+ring*(2.68*Math.sin(ringAngle)-.39*clearance)*scale.z+wave*.055,
        tree*r*Math.sin(angle)*scale.x+sky*depth+love*.28*heartScale.x+ring*(.64+.35*wave)*scale.z);
      projection.applyEuler(group.rotation).multiplyScalar(group.scale.x);
      const factor=15/(15-projection.z);
      const size=(.89+.46*sky+.05*wave+ring*.07+(1.-sky)*(factor-1))*factor*(n>14 ? .83 : 1)*zoom;
      projection.project(camera);
      const x=(projection.x*width*.5).toFixed(1),y=(-projection.y*height*.5).toFixed(1);
      img.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${size.toFixed(3)})`;
      img.style.opacity=(Math.min(1,.88+(factor-1)*2.6+love*.09+.10*ring+.08*sky)*(1-uniforms.uBloom.value)).toFixed(2);
    });
  }
  function resizeBuffer() {
    renderer.setPixelRatio(resolution);
    renderer.setSize(width,height,false);
    basePixel=resolution*Math.max(.60,Math.min(1.85,pixelsPerUnit/94))*Math.max(.65,scale.x);
  }
  function resize() {
    const {clientWidth:w,clientHeight:h}=container;
    if (!h || !w) return;
    width=w; height=h;
    pixelsPerUnit=h/(2*half);
    const room=w/pixelsPerUnit*(desktop.matches ? .272 : .46);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    scale.set(Math.min(room/2.26,desktop.matches ? .879 : .653),1,Math.min(room/3.13,desktop.matches ? .88 : .72));
    // Leave room for the title on desktop and the gesture guide on phones.
    const wide=desktop.matches;
    heartScale.x=Math.min(wide ? 1.20 : .82,w*(wide ? .098 : .148)/pixelsPerUnit);
    heartScale.y=Math.min(heartScale.x*(wide ? 1.2 : 1.32),wide ? 1.04 : .81,(h-(wide ? 126 : 315))/(5.94*pixelsPerUnit));
    uniforms.uStretch.value=w/h;
    const previousLimit=maxResolution;
    maxResolution=Math.min(Math.max(1.35,devicePixelRatio),2.5,Math.sqrt(3750000/(w*h)));
    resolution=Math.min(maxResolution,resolution*maxResolution/previousLimit);
    resizeBuffer();
    thumbnails=[...heartPhotos.querySelectorAll("button")];
    heartPhotos.style.setProperty("--card-width",Math.max(25,pixelsPerUnit*scale.z*.405)+"px");
    placeThumbnails(uniforms.uTime.value);
  }
  new ResizeObserver(resize).observe(container);
  resize();
  renderer.setAnimationLoop(now=>{
    const interval=1000/60;
    if (now+.8<nextFrame) return;
    if (now-nextFrame>interval) nextFrame=now;
    nextFrame+=interval;
    const frameMs=previous ? now-previous : interval;
    const elapsed=Math.min(frameMs/1000,.045);
    previous=now;
    if (frameMs<150) {
      frameCount++;
      if (frameMs>21) lateFrames++;
      if (frameCount===48) {
        if (lateFrames>=9 && resolution>maxResolution*.66) {
          resolution=Math.max(maxResolution*.66,resolution*.84);
          resizeBuffer();
        }
        frameCount=lateFrames=0;
      }
    }
    const progress=transitionDuration ? Math.min(1,Math.max(0,(now-transitionStart)/transitionDuration)) : 1;
    const eased=progress*progress*(3-2*progress);
    weights.lerpVectors(origin,target,eased);
    const pace=motion.matches ? .29 : 1;
    uniforms.uSweep.value=motion.matches ? 0 : 1;
    const burst=!target.y && !motion.matches && progress<1 ? Math.sin(progress*Math.PI)**2 : 0;
    uniforms.uBloom.value=Math.max(burst,uniforms.uBloom.value-elapsed*5);
    const time=uniforms.uTime.value+=elapsed*pace;
    turn=(turn+elapsed*.48*pace)%circle;
    spin+=elapsed*(.115*pace+velocity);
    velocity*=Math.exp(-elapsed*2.3);
    const smooth=1-Math.exp(-elapsed*6.8);
    uniforms.uAlbum.value+=(Number(albumOpen)-uniforms.uAlbum.value)*(1-Math.exp(-elapsed*3.5));
    palmX+=(palmTargetX-palmX)*smooth;
    palmY+=(palmTargetY-palmY)*smooth;
    uniforms.uTurn.value=turn;
    uniforms.uSpin.value=spin+palmX*1.45;
    uniforms.uTilt.value=palmY*.42;
    const beat=time*4.4;
    uniforms.uBeat.value=(beat/circle)%1;
    const pulse=Math.pow(.5+.5*Math.cos(beat-.54),13);
    const echo=Math.pow(.5+.5*Math.cos(beat-2.05),16);
    uniforms.uPulse.value=1+(.145*pulse+.087*echo-.036)*(motion.matches ? .24 : 1);
    const ring=weights.w, love=weights.z;
    group.rotation.set(
      -.11*palmY+ring*(.28+.08*Math.cos(time*.87))+love*.16*Math.cos(time*.84)+weights.x*.115*Math.sin(time*.68),
      .34*palmX+ring*(.50+.36*Math.sin(time*.68+.65))-love*.59*Math.sin(time*.91),
      ring*.045*Math.sin(time*.7)+love*.042*Math.sin(time*.69));
    const wide=desktop.matches;
    const ringFit=wide ? 1 : Math.min(1,(height-310)/(6.08*pixelsPerUnit*scale.z));
    const fit=(1-.10*Math.max(Math.abs(palmX),Math.abs(palmY)))*(1-ring*(1-ringFit));
    palmZoom+=(targetZoom-palmZoom)*(1-Math.exp(-elapsed*5.8));
    // Keep more headroom for the heart at the peak of a beat.
    zoom=palmZoom-Math.max(0,palmZoom-1)*(.52*love+.28*ring+.22*weights.y);
    group.scale.setScalar(fit*zoom);
    uniforms.uPixel.value=basePixel*zoom;
    const center=wide ? Math.max(0,Math.min(.09,(1.71-width/height)*.13))*width*(1-weights.y) : 0;
    const heartCenter=wide ? Math.max(center,width*.075) : 0;
    const shift=center+(heartCenter-center)*(weights.z+.76*ring);
    const lift=wide ? .05+Math.max(.018,56/height-.05)*(weights.z+ring) : -.039*(1-weights.z-ring);
    camera.setViewOffset(width,height,-shift,height*lift,width,height);
    const followX=wide ? Math.min(1.1,width/pixelsPerUnit*.10) : width/pixelsPerUnit*.065;
    group.position.set(palmX*followX,palmY*.40,0);
    const offset=`${(group.position.x*pixelsPerUnit).toFixed(1)}px ${(-group.position.y*pixelsPerUnit).toFixed(1)}px`;
    if (heartPhotos.style.translate!==offset) heartPhotos.style.translate=offset;
    placeThumbnails(time);
    animateParcels(time,turn,weights,scale,uniforms.uBloom.value);
    drawSleigh(time,width,height);
    renderer.render(scene,camera);
  });

  function morph(name) {
    const next=new Vector4(Number(name==="tree"),Number(name==="scatter"),Number(name==="heart"),Number(name==="gift"));
    if (target.equals(next)) return;
    origin.copy(weights);
    target.copy(next);
    transitionStart=performance.now();
    transitionDuration=motion.matches ? 320 : name==="heart" ? 1230 : name==="scatter" ? 880 : origin.y>.4 ? 1130 : 750;
  }
  let dragX;
  container.addEventListener("pointerdown", e=>{
    if (target.y<.5) return;
    dragX=e.clientX;
    container.setPointerCapture(e.pointerId);
  });
  container.addEventListener("pointermove",e=>{
    if (dragX===undefined) return;
    velocity=Math.max(-3,Math.min(3,(e.clientX-dragX)*.32));
    dragX=e.clientX;
  });
  const endDrag=()=>{dragX=undefined;};
  container.addEventListener("pointerup",endDrag);
  container.addEventListener("lostpointercapture",endDrag);
  return {
    mode(name) {
      if (!albumOpen) morph(name);
    },
    album(open) {
      albumOpen=open;
      morph(open ? "scatter" : container.closest(".page").dataset.mode);
    },
    orient(x,y,scale=1) {
      targetZoom=scale;
      palmTargetX=Math.max(-1,Math.min(1,x*1.4));
      palmTargetY=Math.max(-1,Math.min(1,y*1.4));
    },
    resize
  };
}
