import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, Group, LinearFilter,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer
} from "three";
import {effect} from "./fx.js";
import {sampleWords} from "./words.js";
import {colorShader,setColors} from "./palette.js";
import {addMagic} from "./magic.js";
import {strokeTracker,targetLock} from "./motions.js";
import {addLightPhoto} from "./light-photo.js";
import {addSnowfield} from "./snowfield.js";
import {addSky} from "./sky.js";
import {addValley} from "./valley.js";
import {addParcels} from "./parcels.js";
import {createSleigh,unboxDuration} from "./sleigh.js";

const circle=Math.PI*2;
const pearl=[1,.89,.68], white=[1,.99,.94], gold=[1,.61,.17];
const ruby=[.98,.03,.07], emerald=[.025,.86,.37], jade=[.018,.42,.21], frost=[.58,1,.86];

// Six whorls of boughs. Each ornament hangs from the same tip as its needles.
const branches=[16,14,12,10,8,6].map((count,level)=>
  Array.from({length:count},(_,j)=>({
    angle:j*circle/count+level*2.4,
    radius:(2.18-.328*level)*(1+.04*Math.sin(j*7.7+level)),
    y:-2.01+.72*level+.055*Math.cos(4*j+level)
  }))
);
const [low,second,third,fourth,fifth]=branches;
const presentTips=[low[0],low[5],low[11],second[2],second[9],third[4],fourth[6],fifth[1]];
const trinkets=[low[1],low[4],low[9],low[13],low[15],second[1],second[6],second[10],
  second[13],third[0],third[3],third[6],third[11],fourth[3],fourth[7],fifth[2],fifth[6],branches[5][4]];
const photoTips=[third[10],second[5],low[8],fourth[1],fifth[5],second[12],low[3],low[14],
  third[1],second[0],low[6],fourth[4],third[7],low[12],second[7],fifth[3],low[2],fourth[8],second[4],third[9],low[10]];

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
  // Green ribbon loops, split tails and centre knot above the lid.
  if (kind>=3 && kind<=5) {
    const side=i%2 ? 1 : -1;
    if (t<.13) return [.245*u,1.75+.19*v,.22*Math.sin(i)];
    if (t<.35) {
      const s=(1+u)*.5;
      return [side*(1.28*s+.22*v),1.6+.13*Math.sin(s*Math.PI),s*(1.81+.19*Math.abs(v))];
    }
    const a=u*Math.PI, arc=.5+.5*Math.cos(a);
    return [side*(.12+1.22*arc+.065*v),1.74+.68*arc+.39*Math.sin(a)+.115*v,.30*v+side*.17*arc];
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

const modelCount=23200, trailCount=1440, maxSnowGroups=100;
// Each group contains a six-armed crystal and seven free snow particles.
const branch=[[.25,0],[.5,0],[.75,0],[1,0],[.72,.21],[.72,-.21]];
const crystalSize=1+6*branch.length, snowStride=crystalSize+7;
function makeParticles() {
  const rng=seededRandom(1209);
  const pine=seededRandom(2612);
  const signed=()=>rng()*2-1;
  const choose=items=>items[Math.floor(rng()*items.length)];
  const count=modelCount+trailCount+maxSnowGroups*snowStride;
  const data={
    position:new Float32Array(count*3), aCloud:new Float32Array(count*3),
    aHeart:new Float32Array(count*4), aGift:new Float32Array(count*3),
    aColor:new Float32Array(count*3), aStyle:new Float32Array(count*4)
  };
  for (let i=0;i<modelCount;i++) {
    const h=1-Math.pow(rng(),.62);
    const angle=rng()*circle;
    const reach=Math.sqrt(rng());
    let x=0,y=0,z=0;
    let color=choose([jade,jade,jade,emerald,emerald,emerald,frost,pearl,ruby]);
    let size=1.1+rng()**2*3.7, power=.27+rng()*.65, kind=0;
    if(i>=20500) {
      kind=6; size=1.7+rng()*4.4; power=.46+rng()*.42;
      color=choose([gold,pearl,white]);
    } else if(i<720) {
      kind=1;
      color=choose([pearl,pearl,white,white,[1,.72,.42]]);
      size=6+rng()**3*24;
      power=.86+rng()*.63;
    } else if(i>=16100 && i<19000) {
      const t=(i-16100)/2900;
      const phase=t*circle*4.45;
      const r=(1-t)*2.17+.055;
      const spread=.013+.060*rng()**3;
      x=r*Math.cos(phase)+signed()*spread;
      z=r*Math.sin(phase)+signed()*spread;
      y=-2.05+4.62*t+signed()*spread;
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
    if(kind===0 || kind===1 || kind===6) {
      const level=Math.floor(h*branches.length);
      const row=branches[level], slot=angle*row.length/circle;
      const tip=row[Math.floor(slot)];
      // A central spine and paired sprays of needles taper to a drooping point.
      const edge=2*(slot%1)-1;
      const fan=edge*(.16+.84*Math.sin(Math.PI*reach));
      // Alternate layers of fine lateral sprays on each bough.
      const spray=kind===0 && i%4!==0 ? Math.abs(fan)*.11 : 0;
      const a=tip.angle+fan*3.25/row.length;
      const taper=spray ? .75*reach+.25*Math.round(9*reach)/9 : reach;
      const r=tip.radius*(taper+spray)*(1-.15*Math.abs(fan));
      x=r*Math.cos(a);
      z=r*Math.sin(a);
      y=tip.y+1.12*(1-taper)+.13*Math.abs(fan)+(.5-pine())*(.073+.115*(1-reach));
      if (spray && i%5===0) y+=.081*(1-reach)+.064*Math.abs(fan);
      if(kind===0 && reach>.84 && pine()<.28) color=frost;
      if(kind===0 && spray && reach>.42 && i%7===0) color=[.17,.98,.58];
      if(kind===6 && pine()<.74) color=emerald;
      if(i>=2640 && i<2940) {
        x=.14*Math.cos(angle);z=.14*Math.sin(angle);y=-2.55+.96*h;
        color=[.8,.34,.06];
      }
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
      // Part of the gold garland becomes the two loops of the green bow.
      const loop=kind===2 && data.aStyle[i*4+2]>4.19;
      const point=giftPoint(i,loop ? 3 : kind,loop ? 2*(i-16100)/2900-1 : angle/Math.PI-1,v,rng());
      data.aGift.set(point,i*3);
    }
  }
  for (let i=modelCount;i<modelCount+trailCount;i++) {
    const j=i-modelCount;
    data.position.set([j%3,j/trailCount,rng()**3],i*3);
    data.aCloud.set([signed(),signed(),signed()],i*3);
    data.aStyle.set([2+rng()**3*7,rng(),rng()*circle,9],i*4);
  }
  for (let i=modelCount+trailCount;i<count;i++) {
    const j=(i-modelCount-trailCount)%snowStride;
    const root=j<crystalSize ? i-j : i;
    if (i===root) {
      data.aCloud.set([rng(),rng(),rng()],i*3);
      data.aStyle.set([j===0 ? 2 : 0,rng(),rng()*circle,7],i*4);
    } else {
      const angle=Math.floor((j-1)/branch.length)*circle/6;
      const [x,y]=branch[(j-1)%branch.length];
      const c=Math.cos(angle),s=Math.sin(angle);
      data.position.set([x*c-y*s,x*s+y*c,rng()*circle],i*3);
      data.aCloud.copyWithin(i*3,root*3,root*3+3);
      data.aStyle.set([1,data.aStyle[root*4+1],data.aStyle[root*4+2],7],i*4);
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
const pineBase=`${colorShader}
  uniform vec4 uMix;
  uniform vec3 uScale;
  uniform vec2 uHeartScale;
  uniform float uTime, uPixel, uTurn, uSpin, uStretch, uTilt, uSweep, uPulse, uBeat, uBloom, uAlbum;
  uniform float uOpen,uGiftTime,uResolution;
  uniform vec2 uSnowPixel,uLook;
  uniform vec2 uTrack[15];
  uniform float uTouch,uTempo;
  uniform vec4 uJourney,uWave,uGround,uPath;
  uniform float uPhase,uGlobe,uGiftFade;
  uniform float uRadiance,uShower,uAccent;
  uniform float uFilm,uLens,uTextSpan,uPair,uTip,uSkyQuality,uVeil,uWind,uSnowTime,uWonder;
  attribute vec3 aCloud,aGift,aColor,aWords;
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
      p.xz=rotation(uTurn)*p.xz;
      if(kind<2. || kind==6.) {
        float reach=length(position.xz)*.47;
        float breeze=sin(uTime*1.08+position.y*2.2)+.34*sin(uTime*2.12+position.z);
        p.x+=.033*reach*reach*breeze;
        p.y+=.012*sin(wave+aStyle.z)+reach*.033*breeze;
        if(kind==0. && aStyle.z>5.57) {
          float age=fract(uTime*.18+aCloud.z);
          float fall=1.-smoothstep(.04,.52,age);
          p+=vec3(.29*sin(age*10.+aStyle.z)*fall,.058+fall*1.62,aCloud.y*.31*fall);
        }
      }
      if(kind==5.) {
        float ring=fract(uTime*.48+aStyle.z*.31831);
        p.xz*=.91+.31*ring;
        p.y+=.085*sin(ring*6.283);
      }
    }
    // Dust leaves the tip of the rotating star in a descending helix.
    if (kind==3. && aStyle.z<1.28) {
      float t=fract(.54*uTime+aHeart.z);
      float a=5.3*t+2.7*uTime+2.*aCloud.y;
      float r=.12+.52*t;
      p=vec3(r*cos(a),2.96-.83*t+.16*aCloud.x,r*sin(a));
    }
    return p*uScale.x;
  }
`;
const pineRise=`
    float build=1.,arrival=0.,lit=1.;
    // An expanding sphere falls back into a rising cone, settling from the bottom up.
    if(uFilm<11.65) {
      float t=uFilm-5.58;
      float level=clamp((position.y+2.58)/5.82,0.,1.);
      float ready=smoothstep(0.,.94,t-.33-2.31*level-.33*abs(aCloud.z));
      float rise=clamp((t-.1)/3.12,0.,1.);
      float theta=aStyle.z+rise*12.4+2.6*aCloud.y;
      float fan=(1.-rise)*(.6+1.8*abs(aCloud.x));
      float blast=1.-exp(-t*4.5);
      float radius=blast*(fan+.49*abs(aCloud.y));
      vec3 swirl=vec3(cos(theta)*radius,-2.43+rise*(5.1+1.6*aCloud.y)+
        blast*(1.-rise)*(1.1+1.7*aCloud.z),sin(theta)*radius);
      p=mix(swirl*uScale.x,p,ready);
      build=smoothstep(.0,.38,t+.06)*(.08+.92*ready);
      arrival=(1.-ready)*smoothstep(.0,.27,t)*step(.68,abs(aCloud.y)+.56*abs(aCloud.z));
      if(kind==4. || kind==3.) build*=smoothstep(10.1,10.62,uFilm);
      lit=smoothstep(-.12,.08,(uFilm-7.25)*.35-level);
      if(kind==2. || kind==1. || kind==8.) build*=.06+.94*lit;
    }
`;
const pineLight=`
    if (uFilm<11.65) {
      vPower*=build*(.78+.22*lit);
      if(arrival>0.) {
        vColor=mix(vec3(1.,.57,.12),vec3(1.,.96,.63),flash);
        vPower+=arrival*(.28+.68*flash);
        size=2.8+4.2*flash;
      }
      if (kind==4.) size*=1.+1.42*exp(-13.*pow(abs(uFilm-10.56),2.));
    }
`;

// Share the actual needles, camera and lighting cues with the complete shader.
// The first pass needs no photo, hand, gift or heart calculations.
const openingPine=`${pineBase}
  void main() {
    float kind=aStyle.w;
    if (kind>=7.) {gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
    vec3 p=treePosition(kind,position.y*2.4-uTime*1.9);
    ${pineRise}
    vec4 view=modelViewMatrix*vec4(p,1.);
    float flash=pow(.5+.5*sin(uTime*(1.4+mod(aStyle.z,3.6))+aStyle.z*8.),5.);
    float size=aStyle.x;
    float front=smoothstep(-1.6,1.45,view.z+15.);
    vColor=aColor;
    vPower=aStyle.y*(.26+.8*front+.59*flash);
    vKind=kind;
    vAngle=aStyle.z+uTime*.23;
    vFlare=0.;
    if (kind==0.) {size*=1.42;vPower*=1.45;}
    if (kind==1.) {size*=.53+.52*flash;vFlare=(.74+1.1*flash)*step(10.,aStyle.x);}
    if (kind==2.) vColor=vec3(1.,.78,.31);
    if (kind==4.) vAngle=uTime*.08;
    ${pineLight}
    vColor=palette(vColor);
    gl_Position=projectionMatrix*view;
    gl_PointSize=max(1.,size*uPixel*15./-view.z);
  }`;

const vertex=`${pineBase}
  vec3 cloudPosition() {
    vec3 sky=aCloud;
    sky.xz=rotation(uSpin)*sky.xz;
    sky.yz=rotation(uTilt+.1*sin(uTime*.43))*sky.yz;
    sky.xy=rotation(.062*uTime+.21*uAlbum)*sky.xy*(1.+.22*uAlbum);
    return sky*vec3(6.4*uStretch,6.4,12.6);
  }
  vec3 giftPosition(float kind, out vec3 tint, out float light) {
    vec3 p=aGift;
    bool bow=(kind>=3. && kind<=5.) || (kind==2. && aStyle.z>4.19);
    vec3 normal=abs(p.x)>abs(p.z) ? vec3(sign(p.x),0.,0.) : vec3(0.,0.,sign(p.z));
    if(p.y>1.495) normal=vec3(0.,1.,0.);
    vec3 eye=normalize(mat3(modelViewMatrix)*normal);
    float facing=bow ? 1. : smoothstep(.02,.32,eye.z);
    float lit=.6+.4*dot(eye,vec3(.55,.6,.58));
    float sweep=pow(.5+.5*cos(2.8*p.y+1.5*(p.x+p.z)-uTime*3.1),9.);
    if(kind>=2. || (p.y<1.495 && min(abs(p.x),abs(p.z))<.235)) {
      tint=mix(vec3(1.,.43,.045),vec3(1.,.88,.42),sweep);
      light=(.018+facing)*(1.01+1.44*sweep);
      if (bow) {
        tint=mix(vec3(.005,.83,.12),vec3(.16,1.,.49),sweep);
        light*=kind==2. ? .59 : 1.08;
        float edge=clamp((abs(p.x)+.85*abs(p.z)-.2)*.73,0.,1.);
        p.y+=.10*edge*sin(uTime*2.6+2.7*p.x+1.22*p.z);
        p.z+=.08*edge*cos(uTime*2.+p.x*2.);
        p.x+=.04*edge*sin(3.*p.z+uTime);
      }
      if (kind==6.) light*=1.65;
    } else {
      tint=mix(vec3(1.,.003,.018),vec3(1.,.036,.081),sweep);
      if(p.y>.76) tint=mix(tint,vec3(1.,.012,.024),.38);
      if(kind==1. && aStyle.z<1.4) tint=vec3(1.,.63,.24);
      light=(.045+facing)*(.42+1.5*lit*lit+.81*sweep);
      float brocade=cos((p.x+p.z)*15.+10.*p.y)*cos((p.x+p.z)*15.-10.*p.y);
      tint+=vec3(.08,.036,.048)*max(0.,brocade);
      light*=.97+.24*brocade;
      if(abs(abs(p.x)-abs(p.z))<.06) light*=1.75;
      if(p.y>.76 && p.y<1.495) light*=1.55;
      if(p.y<.45) light*=1.-.62*smoothstep(.22,.45,p.y);
    }
    if(p.y>.76) {
      // The lid, trim and bow share a hinge on the back edge.
      vec2 hinge=vec2(.81,-2.16);
      p.yz=hinge+rotation(-1.93*uOpen)*(p.yz-hinge);
      p.yz+=vec2(-.37,.33)*uOpen;
      float shake=step(0.,uGiftTime)*(1.-smoothstep(.16,.44,uGiftTime));
      p.y+=.042*sin(2.1*uTime)*(1.-uOpen)+shake*.077*sin(61.*uGiftTime);
      p.x+=.061*shake*sin(uGiftTime*77.);
      if(kind==6. && aGift.y<1.) {
        tint=mix(tint,vec3(1.,.93,.57),.45+.55*shake);
        light*=1.05+2.5*shake;
      }
      // On the way to the heart, let the lid tumble before it becomes sparks.
      float leap=uJourney.y*(1.-smoothstep(.39,.76,uPhase));
      p.y+=2.22*leap;
      p.xy=rotation(-.76*leap)*p.xy;
      light=mix(light,kind==6. ? 1.95 : bow ? .94 : .42,uOpen);
    }
    // Trace the exposed rim with some of the box's red halo particles.
    if(kind==0. && aStyle.z>5.87 && uOpen>0.) {
      vec2 rim=aGift.xz*(1.83/max(.001,max(abs(aGift.x),abs(aGift.z))));
      p=mix(p,vec3(rim.x,.44,rim.y),uOpen);
      tint=mix(tint,vec3(1.,.55,.12),uOpen);
      light=mix(light,1.1+1.4*sweep,uOpen);
    }
    if(kind==0. && aStyle.z>5.37 && aStyle.z<5.87) {
      vec2 rim=aGift.xz*(1.88/max(.001,max(abs(aGift.x),abs(aGift.z))));
      p=vec3(rim.x,.60+.087*aCloud.y,rim.y);
      tint=vec3(1.,.52,.14);
      light=(.24+.14*sweep+2.85*step(.0,uGiftTime)*(1.-smoothstep(.17,.68,uGiftTime)))*(1.-uOpen);
    }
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
    } else if(kind==0. && aStyle.z>=.9 && aStyle.z<1.43) {
      // A curved travelling wave starts on the front of the heart at each beat.
      float life=fract(uBeat-.08+.025*aHeart.z);
      float span=1.-pow(1.-life,3.);
      r=.91+.86*span;
      z=1.5*(1.-span)+.45*sin(3.*t-7.*life)+.08*aCloud.z;
      tint=mix(vec3(1.,.05,.30),vec3(1.,.8,.68),.5+.5*aHeart.z);
      shine=(1.-smoothstep(.06,.9,life))*smoothstep(0.,.055,life)*2.4;
    } else if(kind==0. && aStyle.z>=1.43 && aStyle.z<1.99) {
      float thread=6.*t-3.2*uTime+.25*aCloud.x;
      r=.68+.11*sin(thread)+.015*aCloud.y;
      z=1.02+.40*cos(thread)+.04*aHeart.z;
      tint=mix(vec3(.99,.003,.058),vec3(1.,.19,.34),ripple);
      shine=1.+1.24*ripple;
    } else if(kind==0. && aStyle.z>=1.99 && aStyle.z<2.42) {
      float a=aHeart.w*2.+uTime*.89;
      float f=.15*aCloud.x;
      vec3 orbit=vec3(3.31*cos(a),.62*sin(2.*a),2.05*sin(a)+f);
      orbit.xy=rotation(.39)*orbit.xy;
      tint=vec3(1.,.22+.44*abs(aCloud.y),.46+.33*abs(aCloud.z));
      shine=.4+.87*(1.+sin(5.*a-uTime*5.));
      edge=orbit.xy;
      r=1.;
      z=orbit.z;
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
      float r=2.17*(1.-h)+.20;
      p+=vec3(r*cos(a),4.84*h-2.22,r*sin(a))*uScale.x*w.x;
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
    // Three luminous filaments share the palm's path, with progressively
    // wider orbits and free-flying embers towards the end of the trail.
    if(kind==9.) {
      // Reuse the trail vertices for the occasional meteor shower or wave.
      if(uShower>0.) {
        float id=floor(position.y*1440.+.5);
        float lane=floor(id/60.);
        float t=mod(id,60.)/60.;
        float seed=fract(.618034*lane+.29);
        float z=fract(lane*.38288+.43);
        float age=uShower*(2.55+1.3*z)-1.72*fract(.427*lane)-t*.14;
        float x=(seed-.5)*2.65+(.5-age)*(.8+.65*z)/max(.65,uStretch);
        gl_Position=vec4(x,1.12-2.24*age,.1,1.);
        gl_Position.xy+=.014*t*aCloud.xy;
        vKind=t==0. ? 1. : 0.;
        vAngle=.47;
        vFlare=vKind*1.25;
        vColor=mix(vec3(1.,.06,.28+.52*z),vec3(1.,.82,.73),pow(1.-t,7.));
        vPower=(1.-t)*(.86+.85*z)*smoothstep(.0,.06,uShower)*(1.-smoothstep(.85,1.,uShower));
        gl_PointSize=max(1.,uResolution*(.65+.69*z)*(t==0. ? 46. : 2.+8.*(1.-t)));
        return;
      }
      if(uWave.w>0. && position.x==2.) {
        float age=uWave.z;
        float angle=6.283185*position.y;
        float radius=(.025+age*(2.-.68*age))*(1.+.15*aCloud.z);
        vec2 offset=vec2(cos(angle),sin(angle))*radius+.017*aCloud.xy;
        gl_Position=vec4(uWave.xy+offset*min(1.,uStretch)/vec2(uStretch,1.),.1,1.);
        vKind=step(.956,aStyle.y);
        vAngle=angle;
        vFlare=vKind;
        vColor=mix(vec3(.24,1.,.94),vec3(1.,.73,.28),.5+.5*aCloud.z);
        vPower=uWave.w*(.52+.88*position.z);
        gl_PointSize=uPixel*(vKind==1. ? 38. : 4.+3.*position.z);
        return;
      }
      if(uTouch<.01) { gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
      float t=position.y, tail=1.-t;
      float sampleAt=t*14.;
      int i=int(sampleAt);
      vec2 anchor=mix(uTrack[i],uTrack[i+1],fract(sampleAt));
      float angle=position.x*2.094395+uTime*4.3-t*12.6;
      float r=.011+.070*t+.042*sin(t*3.14159);
      vec3 p=vec3(cos(angle),sin(angle)*.74,sin(angle+.8))*r;
      p+=aCloud*(.005+(.05+.23*t)*position.z);
      float perspective=1./(1.-p.z*1.45);
      gl_Position=vec4(anchor+p.xy*min(1.,uStretch)/vec2(uStretch,1.)*perspective,.1-p.z,1.);
      float blink=pow(.5+.5*cos(aStyle.z+uTime*5.4),6.);
      vec3 hue=position.x<.5 ? vec3(1.,.58,.09) : position.x<1.5 ? vec3(.16,.98,.84) : vec3(1.,.89,.60);
      hue=mix(hue,vec3(1.,.11,.36),uMix.z*step(.5,position.x)*step(position.x,1.5));
      hue=mix(hue,mix(vec3(1.,.51,.08),vec3(1.,.88,.39),blink),uTip);
      vColor=mix(hue,vec3(1.,.97,.74),.8*pow(tail,8.));
      vAngle=angle*.1;
      vKind=position.y==0. ? 4. : (aStyle.y>.975 ? 1. : 0.);
      vFlare=vKind==1. ? 1.3 : 0.;
      // As the palm rests, the path collapses. Leave a single soft star
      // instead of stacking the light of every filament on the same spot.
      float spread=length((uTrack[0]-uTrack[12])*vec2(uStretch,1.))/min(1.,uStretch);
      float flow=vKind==4. ? 1. : smoothstep(.02,.30,spread);
      vPower=uTouch*sqrt(tail)*(.98+1.15*blink)*perspective*(.055+.945*flow);
      float size=vKind==4. ? 115. : vKind==1. ? 18.+31.*blink : aStyle.x*1.35;
      gl_PointSize=max(1.,uPixel*size*(.6+.5*tail)*perspective*(.55+.45*flow));
      return;
    }
    if(kind==7.) {
      float depth=mix(aCloud.z,floor(aCloud.z*2.999)*.5,.55);
      float speed=.031+.095*depth+.021*aStyle.y;
      float fall=fract(aCloud.y+uSnowTime*speed);
      float sway=sin(uSnowTime*(.53+.34*depth)+aStyle.z);
      float wind=.009*uSnowTime+.022*sin(.42*uSnowTime)+.027*sway+uWind*(.45+.55*depth);
      float x=fract(aCloud.x+wind*(.38+.75*depth)/uStretch);
      gl_Position=vec4((vec2(x,1.-fall)*2.-1.)*1.10,.998,1.);
      // All points of one snow crystal share the same anchor and depth.
      // Turn the flake as a unit so its branches stay attached in the wake.
      vec2 aspect=vec2(uStretch,1.);
      float span=min(1.,uStretch);
      gl_Position.xy-=uLook*(.014+.081*depth*depth)*span/aspect;
      // Slow down at the projected snow surface, settle and dissolve.
      float across=abs(gl_Position.x-uGround.x)*uStretch;
      float lands=uGround.z*(1.-smoothstep(.63,1.91,across/max(uGround.w,.1)));
      float floorY=uGround.y-(depth-.41)*.48*uGround.w;
      float sink=smoothstep(.0,.14,floorY-gl_Position.y+.02)*lands;
      gl_Position.y=mix(gl_Position.y,max(gl_Position.y,floorY),lands);
      float wake=0.;
      if (uTouch>.01) {
        vec2 d=(gl_Position.xy-uTrack[0])*aspect;
        wake=uTouch*(.25+.75*depth)*(1.-smoothstep(.0,.49*span,length(d)));
        vec2 gust=clamp((uTrack[0]-uTrack[5])*aspect,vec2(-.2),vec2(.2));
        gl_Position.xy+=(rotation(-1.45*wake)*d*(1.+.55*wake)-d+.53*gust*wake)/aspect;
      }
      float screen=mix(.82,1.08,smoothstep(.45,1.5,uStretch));
      vAngle=aStyle.z+uSnowTime*(aStyle.y-.5)*1.4+.44*sway-1.9*wake;
      vColor=mix(vec3(.58,.76,1.),vec3(.97,.99,1.),depth);
      vPower=(.31+.61*depth)*(.90+.10*sway)*(uWonder>0. && uWonder<4. ? .43 : 1.);
      vFlare=0.;
      vKind=0.;
      float diameter=2.4+7.*depth;
      if(aStyle.x==0.) {
        float nearLens=smoothstep(.80,1.,depth);
        diameter+=nearLens*11.;
        vPower*=1.-.65*nearLens;
      }
      if(aStyle.x>0.) {
        float glow=.5+.5*sin(3.2*uTime+position.z+4.*length(position.xy));
        float drift=smoothstep(.79,.98,fall)+1.-smoothstep(.02,.16,fall);
        vec2 offset=rotation(vAngle)*position.xy;
        offset.x*=.82+.18*cos(1.3*uTime+aStyle.z+2.*wake);
        offset+=drift*vec2(cos(position.z),sin(position.z))*.85;
        gl_Position.xy+=offset*(7.+15.*depth*depth)*screen*uSnowPixel;
        diameter=(3.7+2.8*depth+.9*glow)*(aStyle.x==2. ? 1.65 : 1.);
        vPower=(.62+.48*depth)*(.72+.54*glow)*(1.-.75*drift);
        vColor=mix(vec3(.46,.78,1.),vec3(.97,.99,1.),glow);
      }
      float blur=uLens*smoothstep(.86,.997,depth);
      diameter+=blur*(aStyle.x>0. ? 5. : 16.)*uSkyQuality;
      vPower*=(1.-.64*blur)*(.76+.24*uSkyQuality);
      float words=1.-dot(uMix,vec4(1.));
      vPower*=1.-.84*words*(1.-smoothstep(.24,.56,abs(gl_Position.y)));
      vColor=mix(vColor,vec3(1.,.88,.61),.76*wake);
      vPower*=1.-sink;
      diameter*=1.-.65*sink;
      vColor=mix(vColor,palette(vColor),.38);
      gl_PointSize=uResolution*diameter*screen*(1.+.18*wake);
      return;
    }
    if(uVeil>.92 && mod(float(gl_VertexID),4.)>0.) {
      gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
    }
    // Thin the least prominent fill lights first. Never thin text, ribbon or stars.
    if (uSkyQuality<.99 && (kind==0. || kind==6.) && dot(uMix,vec4(1.))>.99 &&
        aStyle.y<.74 && fract(.618034*float(gl_VertexID))<(1.-uSkyQuality)*.88) {
      gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return;
    }
    float wave=position.y*2.4-uTime*1.9;
    float sparkle=.5+.5*sin(uTime*(1.4+mod(aStyle.z,3.6))+aStyle.z*8.);
    float flash=pow(sparkle,5.);
    float letters=clamp(1.-dot(uMix,vec4(1.)),0.,1.);
    float motion=max(0.,1.-dot(uMix,uMix)-letters*letters)*uSweep;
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

    float reveal=uSweep>.0 && uFilm>13. ? smoothstep(.0,.74,uTime+.21) : 1.;
    p+=aCloud*(1.-reveal)*2.7;
    float fountain=0.;
    if(kind==0. && aStyle.z<.87 && uOpen>0.) {
      float launch=.28+.80*floor(4.*aStyle.z/.87)+.30*abs(aCloud.y);
      float t=clamp((uGiftTime-launch)/1.25,0.,1.);
      fountain=uOpen*smoothstep(0.,.1,t)*(1.-smoothstep(.74,1.,t));
      vec3 spark=vec3(aCloud.x*(1.+5.*t),.35+(11.+6.*aCloud.y)*t*(1.-t),aCloud.z+2.*t);
      p=mix(p,spark*uScale.z,fountain);
    }
    float dawn=0.;
    if(kind==0. && aStyle.z>1. && aStyle.z<1.62 && uGiftTime>.12 && uGiftTime<1.62) {
      float t=clamp((uGiftTime-.12)/1.50,0.,1.);
      float a=atan(aCloud.y,aCloud.x)+t;
      float wavefront=step(1.39,aStyle.z);
      float r=mix((.075+.53*t)*abs(aCloud.z),(.40+4.6*t)*(.99+.023*aCloud.z),wavefront);
      float h=mix(.46+6.4*fract(t*1.35+aCloud.z*.54),.46+.3*t+.1*aCloud.y,wavefront);
      dawn=w.w*smoothstep(.0,.16,t)*(1.-smoothstep(.50,1.,t));
      p=mix(p,vec3(cos(a)*r,h,sin(a)*r)*uScale.z,dawn);
    }
    if(w.z>.01 && uShower>.0 && kind==0. && aStyle.z>5.37) {
      float life=smoothstep(.0,.18,uShower)*(1.-smoothstep(.78,1.,uShower));
      float index=mod(float(gl_VertexID),7.);
      float a=6.283185*index/7.+uTime*.95;
      float side=.11+.036*cos(index+uTime*3.);
      vec3 centre=vec3(3.58*cos(a),2.91*sin(a)+.26*sin(2.*a),1.74*sin(a+1.15));
      p=mix(p,vec3((centre.xy+side*aHeart.xy)*uHeartScale,centre.z*uHeartScale.x),life*w.z);
      heartColor=mix(heartColor,vec3(1.,.29,.52),life);
      heartLight+=2.8*life;
    }
    ${pineRise}
    if(letters>.0 && aWords.z>=0.) {
      float arc=aWords.z*6.283+uTime*1.31;
      p+=letters*vec3(aWords.xy*uTextSpan+vec2(cos(arc),sin(arc))*.006,
          .092*sin(arc)+.064*cos(10.*aWords.x+uTime));
    }
    float planet=w.y*uGlobe,orbitRing=0.,rimLight=0.;
    if (planet>.0) {
      vec3 n=normalize(aCloud+vec3(.00001));
      float band=sin(21.*n.y+1.9*sin(n.z*6.+uTime)+.65*sin(8.*n.x));
      n.xz=rotation(uSpin+uTime*.28)*n.xz;
      vec3 globe=n*(1.8+.031*band);
      rimLight=pow(1.-abs(n.z),2.)+.13*band;
      if (kind==2. || kind==8. || kind==6.) {
        orbitRing=1.;
        float a=aStyle.z+.72*uTime;
        float r=2.13+.71*abs(aCloud.z)+.12*sin(4.*a+uTime);
        globe=vec3(r*cos(a),.25*r*sin(a)+.055*aCloud.x,.92*r*sin(a));
        globe.xy=rotation(.39)*globe.xy;
      }
      p=mix(p,globe*min(1.08,uStretch*1.10),planet);
    }
    float gathering=0.;
    if(uWonder>0. && uWonder<5.) {
      float delay=fract(aStyle.z*3.7)*.36;
      gathering=smoothstep(.55+delay,2.35+delay,uWonder)*(1.-smoothstep(3.02+delay,4.53+delay,uWonder));
      float radius=sin(gathering*3.14159)*1.29;
      float az=aStyle.z+gathering*6.28+uWonder;
      // Fold the pine into a five-pointed star, then unfold it into the heart.
      float k=fract(float(gl_VertexID)*.618034)*10.;
      float a=floor(k)*.628319+1.5708;
      float r=mod(floor(k),2.)<1. ? .86 : .36;
      vec2 edge=mix(r*vec2(cos(a),sin(a)),(1.22-r)*vec2(cos(a+.628319),sin(a+.628319)),fract(k));
      vec2 star=edge*min(1.,sqrt(fract(aStyle.z*5.7))*1.25);
      star.y+=2.91*(1.-smoothstep(.7,2.7,uWonder));
      p=mix(p,vec3(star,.065*aCloud.z)*min(uScale.x,1.27),gathering);
      p+=vec3(cos(az),.31*sin(az*2.),sin(az))*radius;
    }
    vec4 view=modelViewMatrix*vec4(p,1.);
    // Send sparks out from the rotating surface, reaching both ends of a wide or tall view.
    float drift=kind==0. && aStyle.z<.95 && uFilm>9.2 ? (w.x+w.w)*(1.-fountain) : 0.;
    float age=fract(uBeat+aHeart.z);
    if(drift>0.) {
      vec2 ray=normalize(mix(aCloud.xy,p.xy,w.w)+vec2(.0001));
      ray=rotation(age*(.55+.42*aCloud.z))*ray;
      view.z+=drift*age*(2.+4.*aCloud.z);
      view.xy=mix(view.xy,ray*vec2(uStretch,1.)*(-view.z*.43),drift*age*(.7+.3*age));
    }
    // In camera space the burst reaches the corners on both tall and wide screens.
    float burst=0.,ribbon=0.;
    if (uBloom>0.) {
      float seed=aStyle.z/6.2831853;
      // Let the three comets lead a fraction of the sparks into the next
      // shape. The rest still spread all the way to the screen corners.
      if (kind==8. || (kind==0. && abs(aHeart.z)<.23)) {
        float lane=kind==8. ? aGift.x : floor(3.*seed);
        float tail=kind==8. ? aGift.y : fract(3.*seed);
        float a=lane*2.094395+uTime*4.55-tail*3.75;
        float r=.78-.64*tail+.028*sin(3.*a+tail*4.);
        float scatter=kind==8. ? .005+.028*tail*tail : .032+.085*tail;
        vec3 path=vec3(r*cos(a),r*sin(a),.53*sin(a+.47)+.18*cos(2.*a));
        path+=aCloud*scatter;
        vec2 span=mix(vec2(uStretch,1.),vec2(min(1.,uStretch)),.40);
        path*=vec3(3.6*span,3.45);
        path.z-=15.;
        ribbon=smoothstep(.03,.72,uBloom);
        view.xyz=mix(view.xyz,path,ribbon);
      } else {
        burst=smoothstep(.25*seed,1.,uBloom);
        vec2 ray=rotation(uTime*.86+3.*seed)*normalize(aCloud.xy+vec2(.0001));
        float radius=1.58*sqrt(seed);
        view.z=mix(view.z,-15.+5.*aCloud.z,burst);
        view.xy=mix(view.xy,ray*radius*vec2(uStretch,1.)*(-view.z*.24),burst);
      }
    }
    // Direct shape-to-shape transitions borrow particles from the actual
    // source and destination, so the last frame is the target at rest.
    float knot=0.,petal=0.,iris=0.;
    vec3 hue=vec3(1.);
    if(uJourney.x>.001 && (kind==2. || kind==6.)) {
      knot=uJourney.x;
      float t=clamp((position.y+2.05)/4.62,0.,1.);
      float side=mod(float(gl_VertexID),2.)<1. ? -1. : 1.;
      float a=6.283185*t+5.3*(1.-uJourney.z)+.025*aCloud.x;
      float arc=.5+.5*cos(a);
      vec3 loop=vec3(side*(.01+1.34*arc),.21+.63*arc+.46*sin(a),.27*side*arc+.16*sin(2.*a));
      if(kind==6.) {
        t=.5+.5*aHeart.z;
        loop=vec3(side*(.01+t*.99+.12*sin(6.*t)),.21-1.31*t,.38*sin(3.4*t));
      }
      loop+=aCloud*vec3(.056,.078,.14);
      loop*=mix(1.78,.86,smoothstep(.52,.94,uJourney.z))*min(1.,uStretch*1.22);
      loop.y+=1.56*uScale.z*smoothstep(.45,.97,uJourney.z);
      loop.xz=rotation(2.9*(uJourney.z-.5))*loop.xz;
      loop.z-=14.;
      view.xyz=mix(view.xyz,loop,knot);
      hue=mix(vec3(1.,.52,.09),vec3(.035,1.,.34),smoothstep(.35,.84,uJourney.z+.15*aCloud.x));
    } else if(uJourney.y>.001 && kind==0. && aStyle.z<4.8) {
      // Eight clusters, one colour per explosion. Each jet has a short tail.
      float lane=floor(aStyle.z/.6);
      float t=3.141593*(.14+.235*floor(lane*.5))*(mod(lane,2.)<1. ? 1. : -1.);
      float st=sin(t);
      vec3 center=vec3(2.82*st*st*st,.178*(13.*cos(t)-5.*cos(2.*t)-2.*cos(3.*t)-cos(4.*t)+2.62),0.);
      center.xy*=uHeartScale*.91;
      float age=clamp((uJourney.z-.14-.021*lane)*2.5,0.,1.);
      float ray=floor(fract(aStyle.z/.6)*44.);
      float z=(ray+.5)/22.-1.;
      float a=ray*2.39996+lane;
      vec3 velocity=vec3(vec2(cos(a),sin(a))*sqrt(max(0.,1.-z*z)),z);
      float span=1.-pow(1.-age,3.);
      vec3 flower=center+velocity*(.81+.27*aHeart.z)*span*min(1.42,uStretch*1.6)+aCloud*.045;
      flower.y-=.31*age*age;
      flower.z-=15.;
      petal=uJourney.y;
      view.xyz=mix(view.xyz,flower,petal);
      hue=mix(vec3(1.,.025,.25),vec3(1.,.6,.73),.5+.5*cos(2.4*lane+aCloud.z));
    } else if(uJourney.w>.001 && (kind==2. || kind==6.)) {
      iris=uJourney.w;
      float a=aHeart.w+7.8*uJourney.z;
      float radius=(.38+2.81*pow(1.-smoothstep(.02,.40,uJourney.z),2.))*(1.+.09*aCloud.z);
      vec3 ring=vec3(vec2(cos(a),sin(a))*radius*min(1.,uStretch),-14.+.6*sin(3.*a));
      view.xyz=mix(view.xyz,ring,iris);
    }
    // Use the real model points in each passage. Keep the outer sparks
    // free to sweep all the way across portrait and landscape screens.
    float trail=0.;
    vec3 streak=vec3(1.,.65,.18);
    if (uPath.x>0. && (kind==8. || kind==2. || kind==6. || aStyle.z>4.65)) {
      float strand=mod(float(gl_VertexID),3.);
      float f=.5+.5*aHeart.z;
      float a=2.094*strand+5.8*f-8.4*uPhase+.13*aCloud.z;
      float r=(1.14+1.44*sin(f*3.14)+.21*aCloud.x)*min(1.05,uStretch);
      vec3 ribbon=vec3(r*cos(a),4.8*f-3.2+1.85*uPhase,-15.+r*sin(a));
      trail=uPath.x;
      view.xyz=mix(view.xyz,ribbon,trail);
      streak=mix(vec3(1.,.62,.13),vec3(1.,.036,.42),smoothstep(.23,.75,uPhase+.31*f));
    } else if (uPath.y>0.) {
      float level=clamp((position.y+2.6)/5.9,0.,1.);
      float grow=smoothstep(.24,.85,uPhase+.22*(1.-level)+.045*aCloud.y);
      float a=aStyle.z+6.2*uPhase;
      float y=clamp((uPhase-.23)*1.58,.0,1.);
      vec3 rising=vec3(cos(a)*(1.-grow),-2.56+5.28*y+.85*aCloud.y,-15.+sin(a)*(1.-grow));
      vec3 branch=(modelViewMatrix*vec4(treePosition(kind,wave),1.)).xyz;
      view.xyz=mix(view.xyz,mix(rising,branch,grow),uPath.y);
      trail=uPath.y*(1.-grow);
      streak=mix(vec3(1.,.09,.29),vec3(1.,.86,.42),y);
    } else if (uPath.z>0.) {
      float lane=floor(4.*fract(aStyle.z));
      float f=pow(.5+.5*aHeart.z,.57);
      float a=lane*1.571+5.2*f-8.*uPhase+.33*aCloud.z;
      float r=(.15+f*5.5)*(1.-.84*uPhase)*min(1.38,uStretch);
      vec3 spiral=vec3(cos(a)*r,.41*sin(a)*r-.42+.29*aCloud.y+.44*cos(3.*a),-15.+.87*r*sin(a));
      view.xyz=mix(view.xyz,spiral,uPath.z);
      trail=uPath.z;
      streak=mix(vec3(.20,.65,1.),vec3(1.,.76,.25),.5+.5*cos(lane*2.2+aCloud.x));
    } else if (uPath.w>0. && aStyle.z>2.2) {
      // A short tunnel through the opening heart.
      float a=aHeart.w;
      float r=(.74+3.8*uPhase+.18*aCloud.z)*min(1.,uStretch);
      vec3 tunnel=vec3(r*cos(a),r*sin(a),-13.+5.1*uPhase+1.9*aCloud.z);
      view.xyz=mix(view.xyz,tunnel,uPath.w);
      trail=uPath.w;
      streak=mix(vec3(1.,.23,.42),vec3(1.,.83,.49),uPhase);
    }
    float paired=0.;
    if(uPair>0.) {
      float side=mod(float(gl_VertexID),2.)==0. ? 1. : -1.;
      float t=smoothstep(.0,.92,uPair+.16*aCloud.z);
      float a=aStyle.z+uPair*7.9;
      vec3 spiral=vec3(side*(1.-t)*uStretch*4.9+(.24+1.21*t)*cos(a),
        (.11+.57*t)*sin(a)+1.25*aCloud.y*(1.-t),-15.+1.8*aCloud.z);
      paired=smoothstep(.0,.24,uPair)*(1.-smoothstep(.37,.92,uPair));
      view.xyz=mix(view.xyz,spiral,paired);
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
      hue=mix(hue,vec3(1.,.026,.05),w.w*step(.5,aGift.x));
      vColor=mix(hue,vec3(1.,.94,.74),pow(tail,17.)*.76);
      vKind=tip;
      vFlare=tip*2.25;
      size=mix(1.9+tail*3.1+flash*4.,88.,tip);
      vPower=(.24+1.44*front)*tail*(.62+1.25*flash);
      if(aGift.y>.001 && aGift.y<.004) {size=119.; vPower=.15+.25*front; vColor=hue;}
      else if(ribbon>0.) {
        float sparkle=.5+.5*cos(46.*aGift.y+uTime*6.);
        size*=1.+ribbon*(.50+.26*sparkle)*(1.-tip);
        vPower+=ribbon*sqrt(tail)*(.60+.70*sparkle);
      }
      float height=fract(aGift.x/3.+uTime*.13-aGift.y*.27);
      vPower*=mix(1.,smoothstep(.0,.03,min(height,1.-height)),w.x*(1.-ribbon))*(1.-.86*uAlbum);
    } else if(kind==6.) {
      size*=.79+w.y*(.82+1.23*flash);
      vPower*=.85+flash;
      vFlare=flash*w.y*.8;
    } else if(kind==4.) {
      size*=smoothstep(.52,.92,w.x);
      vPower=aStyle.y*smoothstep(.5,.94,w.x)*(.83+.16*sin(uTime*2.)+.39*uTempo);
      size*=.84+.27*uTempo;
      vAngle=uTime*.08;
      size*=1.+.26*pow(.5+.5*cos(uTime*1.67),9.);
    } else if(kind==1.) {
      vFlare=(.74+1.1*flash)*step(10.,size);
      size*=.72+.52*flash+w.y*.85-.24*w.z-.15*w.w-.19*w.x;
      vPower*=.96+.49*flash;
      float stepLight=pow(.5+.5*cos((position.y+2.)*1.46-2.46*uTime),9.);
      vPower*=1.+w.x*(1.35*stepLight-.21);
    } else {
      if(kind>=2.) size=mix(1.55+sparkle*1.45,size,w.x);
      if(kind==2.) vPower*=1.+w.x*(1.12*front-.55+.25*sin(wave*2.));
      if(kind==0.) size*=1.32+.24*w.w+.10*w.x;
      if(kind>=3. && kind<6.) size*=1.+1.03*w.w+.74*w.z;
      if(kind==3.) {
        if(aStyle.z<1.28) {
          float age=fract(.54*uTime+aHeart.z);
          vPower*=1.-w.x*age;
          size*=1.+w.x*(.62*flash);
        } else vPower+=w.x*.79;
      }
      size*=(1.+.35*flash)*(1.-.19*w.y);
      vPower*=1.-.24*w.y+.18*w.w;
    }
    if(kind==0. && w.x>0.) {
      if(aStyle.z>5.57) {
        float age=fract(uTime*.18+aCloud.z);
        float frost=w.x*smoothstep(.03,.32,age)*(1.-smoothstep(.73,.99,age));
        vColor=mix(vColor,vec3(.67,.88,1.),frost);
        size*=1.+.52*frost;
        vPower*=1.+.83*frost;
      }
      float sweep=pow(.5+.5*cos(4.*position.y-3.25*uTime+aCloud.x),7.);
      vec3 gleam=mix(vec3(.02,1.,.54),vec3(.65,1.,.87),smoothstep(.35,.63,aCloud.y));
      vColor=mix(vColor,gleam,.62*sweep*w.x);
      vPower*=1.+w.x*(.26+sweep*(.45+.61*front));
    }
    if(kind==2. && w.x>0.) {
      float path=position.y*4.4*w.x;
      float chase=pow(.5+.5*cos(path-uTime*4.55),6.);
      float gold=w.x;
      vColor=mix(vColor,vec3(1.,.58+.32*chase,.16+.36*chase),gold);
      size*=1.+gold*(-.13+.69*chase);
      vPower*=1.+gold*(-.10+.94*chase+.31*uTempo);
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
        float rim=aStyle.z>5.87 ? uOpen : 0.;
        size+=w.w*(21.-16.*rim);
        vPower*=1.-(.85-.62*rim)*w.w;
      }
    }
    if(drift>0.) {
      vec3 ember=mix(vec3(.04,1.,.69),vec3(1.,.017,.045),w.w);
      vec3 glow=mix(ember,vec3(1.,.64,.16),smoothstep(-.4,.16,aCloud.z));
      vColor=mix(vColor,mix(glow,vec3(1.,.91,.63),flash),drift);
      vPower=mix(vPower,(.72*(1.45+1.9*flash))*smoothstep(.0,.08,age)*(1.-smoothstep(.57,1.,age)),drift);
      vPower*=1.-.52*w.x;
      vPower*=1.-w.w*drift*(.30+.70*step(.68,aStyle.z));
      size*=1.+drift*(.13+.65*flash);
    }
    if(fountain+dawn>0.) {
      vColor=mix(vColor,vec3(1.,.53+.39*flash,.11+.45*flash),fountain+dawn);
      vPower=mix(vPower,.86+flash,fountain+dawn);
      size+=dawn*(2.+4.*flash);
    }
    if(burst>0.) {
      vec3 tint=mix(vec3(.04,.96,.69),vec3(1.,.026,.05),smoothstep(.0,.45,uMix.w));
      tint=mix(tint,vec3(1.,.05,.15),smoothstep(.0,.45,uMix.z));
      vec3 spark=mix(tint,vec3(1.,.83,.44),.5+.5*sin(aStyle.z*7.+uTime*3.));
      vColor=mix(vColor,spark,burst);
      vPower=mix(vPower,aStyle.y*(.68+flash),burst);
      size=mix(size,kind==1. ? aStyle.x*1.55 : min(12.,aStyle.x*1.85),burst);
    }
    if(ribbon>0. && kind==0.) {
      vec3 hot=mix(vec3(.09,1.,.78),vec3(1.,.08,.33),smoothstep(.0,.45,w.z+w.w));
      vColor=mix(vColor,mix(hot,vec3(1.,.78,.31),smoothstep(-.55,.55,aCloud.y)),ribbon);
      vPower=mix(vPower,(.67+1.2*flash)*(.65+.48*front),ribbon);
      size=mix(size,4.5+5.*flash,ribbon);
    }
    vPower*=1.+motion*.98;
    vPower*=1.-.69*(uJourney.x+uJourney.y);
    if(knot+petal+iris>.001) {
      float strength=knot+petal+iris;
      if(iris>0.) hue=vec3(1.,.56,.22);
      vColor=mix(vColor,hue,strength);
      size=mix(size,3.5+flash*4.+petal*1.35,strength);
      vPower=mix(vPower,(.62+1.32*flash)*(1.-iris*.71),strength);
    }
    if(uRadiance>0. && w.x>.01) {
      float crest=1.-smoothstep(.1,1.42,abs(position.y-3.55+8.5*uRadiance));
      float lit=w.x*(.19+.71*crest)*smoothstep(.0,.10,uRadiance)*(1.-smoothstep(.72,1.,uRadiance));
      float spark=lit*(.47+.53*flash);
      vColor=mix(vColor,vec3(1.,.72,.24),lit);
      size*=1.+.32*spark;
      vPower*=1.+spark*.89;
    }
    vPower*=1.+uAccent*(kind==1. || kind==2. ? .55 : .14);
    if(kind==0. && (w.x+w.z+w.w)>.01) {
      float glint=pow(.5+.5*sin(4.*p.y+atan(p.z,p.x)*3.-uTime*2.6),12.);
      float ripple=1.-smoothstep(.0,.23,abs(length(p.xy)-3.8*fract(uBeat)));
      vPower*=1.+w.x*.34*glint+w.z*.47*ripple+.45*w.w*uOpen*glint;
    }
    vPower*=.18+.82*reveal;
    ${pineLight}
    if(trail>.001) {
      vColor=mix(vColor,streak,trail);
      size=mix(size,3.1+flash*4.9,trail);
      vPower=mix(vPower,(.38+1.2*flash)*(.56+.54*front),trail);
    }
    if(paired>0.) {
      vColor=mix(vColor,mix(vec3(1.,.03,.28),vec3(1.,.77,.42),flash),paired);
      vPower=mix(vPower,(.15+.36*flash),paired);
    }
    if (letters>.0) {
      if(aWords.z<0.) {
        vPower*=1.-smoothstep(.36,.92,letters);
        if(letters>.999){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      } else {
        float glow=pow(.5+.5*cos(17.*aWords.x-uTime*2.8+aWords.y*3.),5.);
        float shine=step(.986,aWords.z)*flash;
        vColor=mix(vColor,mix(vec3(1.,.56,.17),vec3(1.,.95,.70),.30+glow*.38+.26*flash),letters);
        float px=max(1.,uResolution/max(.7,uPixel));
        size=mix(size,(3.12+1.94*flash+shine*22.)*clamp(.23*uTextSpan,.83,1.51)*sqrt(px),letters);
        vPower=mix(vPower,1.14+.64*glow+.48*flash,letters);
        vKind=mix(vKind,shine>.03 ? 1. : 0.,step(.5,letters));
        vFlare=mix(vFlare,1.84*shine,letters);
      }
    }
    // Fade the scattered stars behind the album, leaving the snow in motion.
    vPower*=(1.-uAlbum*w.y)*(1.-.86*uGiftFade);
    // Compensate for the wider spacing of the star field on landscape screens.
    size*=1.+.20*smoothstep(.8,1.8,uStretch)*max(w.y,burst);
    gl_Position=projectionMatrix*view;
    if(uWave.w>.001 && gl_Position.w>0.) {
      vec2 aspect=vec2(uStretch,1.);
      vec2 d=(gl_Position.xy/gl_Position.w-uWave.xy)*aspect;
      float r=length(d)/min(1.,uStretch);
      float waveFront=.025+uWave.z*(2.-.68*uWave.z);
      float kick=(1.-smoothstep(.0,.19,abs(r-waveFront)))*uWave.w*(1.-.55*w.x*step(.001,uRadiance));
      gl_Position.xy+=d/max(.12,r)*kick*.13/aspect*gl_Position.w;
      vColor=mix(vColor,vec3(1.,.80,.39),kick*.79);
      vPower*=1.+1.38*kick;
      size*=1.+.32*kick;
    }
    // Move the projected particles through a local vortex. Keep the tree's
    // mounted ornaments anchored and let the centre spring back on release.
    if(uTouch>.01 && kind!=4. && kind!=8. && gl_Position.w>0.) {
      vec2 aspect=vec2(uStretch,1.);
      vec2 d=(gl_Position.xy/gl_Position.w-uTrack[0])*aspect;
      float pull=(1.-smoothstep(.015,.38*min(1.,uStretch),length(d)))*uTouch*(.35+.65*front);
      // Trace successive branches as the fingertip passes over the pine.
      if(w.x>.1 && uTip>.0) {
        for (int k=0;k<12;k+=3) {
          vec2 delta=(gl_Position.xy/gl_Position.w-uTrack[k])*aspect;
          float paint=(1.-smoothstep(.02,.21*min(1.,uStretch),length(delta)))*(1.-float(k)/13.)*w.x;
          vColor=mix(vColor,vec3(1.,.79,.21),paint);
          vPower*=1.+1.35*paint;
          size*=1.+.33*paint;
        }
      }
      if(pull>.001) {
        vec2 next=rotation(1.38*pull)*d*(1.-.37*pull);
        gl_Position.xy+=(next-d)/aspect*gl_Position.w;
        vColor=mix(vColor,vec3(1.,.75,.30),.68*pull);
        vPower*=1.+pull*1.2;
        size*=1.+pull*.4;
      }
    }
    // Defocus only the front and back of the drifting field. The pine stays sharp.
    float blur=uLens*smoothstep(2.4,5.6,abs(view.z+15.))*max(w.y,drift);
    size+=blur*12.*uSkyQuality;
    vPower*=1.-.66*blur;
    if (planet>.0) {
      vec3 ice=mix(vec3(.035,.23,.95),vec3(.12,1.,.94),clamp(.32+rimLight,0.,1.));
      vec3 color=mix(ice,mix(vec3(1.,.41,.07),vec3(1.,.88,.62),flash),orbitRing);
      vColor=mix(vColor,color,planet);
      vPower=mix(vPower,(.22+.66*front+1.45*rimLight+.42*flash)*(.8+.22*orbitRing),planet);
      size=mix(size,2.3+3.1*flash+step(.987,aStyle.y)*11.,planet);
    }
    if(kind==0. || kind==6.) vPower*=1.+.39*(1.-uSkyQuality);
    vColor=palette(vColor);
    vPower*=1.-uVeil*.73;
    size*=1.-uVeil*.47;
    if(gathering>.0) {
      size=mix(size,3.5+2.*flash,gathering);
      vPower=mix(vPower,.28+.23*flash,gathering*gathering);
      vColor=mix(vColor,vec3(1.,.65,.18),gathering);
    }
    gl_PointSize=max(1.,size*uPixel*depth);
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
    if(vKind==6.) value+=light.b*vFlare;
    if(vKind==4.) {
      vec2 f=abs(gl_PointCoord-.5);
      float beam=exp(-157.*f.y)*max(0.,1.-f.x*2.);
      value=.68*light.a+.85*light.b+.45*beam;
    }
    gl_FragColor=vec4(vColor,value*vPower);
  }`;

export function createParticles(container,motion,musicPosition,onDraw) {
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
  const options={sky:true,lens:true,trail:true,theme:"classic",quality:"auto"};
  const input=makeParticles();
  const geometry=new BufferGeometry();
  for (const [name,values] of Object.entries(input)) {
    geometry.setAttribute(name,new BufferAttribute(values,name==="aStyle" || name==="aHeart" ? 4 : 3));
  }
  const wordPoints=new BufferAttribute(new Float32Array(input.position.length),3);
  geometry.setAttribute("aWords",wordPoints);
  let wordRatio=1,lastWord;
  const weights=new Vector4(1,0,0,0), origin=weights.clone(), target=weights.clone();
  const scale=new Vector3(1,1,1), heartScale=new Vector2();
  const track=Array.from({length:15},()=>new Vector2());
  const cursor=new Vector2(),look=new Vector2();
  const journey=new Vector4(0,0,0,0),wave=new Vector4(0,0,0,0);
  let waveStart=-Infinity,showerStart=-Infinity,lightStart=-Infinity;
  let planet=false,explosion=-Infinity,duoLift=0,liftTarget=0;
  let stroke=strokeTracker(),source;
  function sketch(x,y,input) {
    if (motion.matches || !options.trail || albumOpen || filmDone || page.dataset.play || document.querySelector("dialog[open]")) return;
    if (source!==input) { stroke=strokeTracker();source=input; }
    const shape=stroke(x,y,performance.now(),width/height);
    if (!shape) return;
    if (shape.action==="circle") magic.circle(shape);
    onDraw(shape.action);
    return shape.action;
  }
  let dolly=0,orbit=0,afterFrame,filmDone,filmStart=0,twist=0,targetTwist=0;
  const meter=document.getElementById("fps");
  let gust=0;
  let skyQuality=1,lastTip=-Infinity,pairStart=-Infinity;
  let arrival=document.getElementById("arrival");
  let lastTouch=-Infinity, lastPointer=-Infinity, focus=0, rhythm=0;
  function trace(x,y,fromPalm=false) {
    if (albumOpen || motion.matches) return;
    const now=performance.now();
    const dt=now-lastTouch;
    const distance=Math.hypot((x-cursor.x)*Math.min(1.5,width/height),y-cursor.y);
    if (dt>0 && dt<175 && (lastPointer===-Infinity)===fromPalm &&
        distance>Math.max(fromPalm ? .21 : .075,dt*.0034) && now-waveStart>825) {
      waveStart=now;
      wave.set(cursor.x,cursor.y,0,0);
    }
    cursor.set(x,y);
    if (now-lastTouch>650) track.forEach(p=>p.copy(cursor));
    lastTouch=now;
    lastPointer=fromPalm ? -Infinity : now;
  }
  const uniforms={
    uVeil:{value:0},uWind:{value:0},uSnowTime:{value:0},uWonder:{value:-1},uFilm:{value:99},uLens:{value:1},uSky:{value:1},uTextSpan:{value:1},
    uPair:{value:0},uTip:{value:0},uSkyQuality:{value:1},
    uPath:{value:new Vector4()},uPhase:{value:0},uGlobe:{value:0},uGiftFade:{value:0},
    uJourney:{value:journey},uWave:{value:wave},uAccent:{value:0},uRadiance:{value:0},uShower:{value:0},
    uTrack:{value:track},uTouch:{value:0},uTempo:{value:0},uLook:{value:new Vector2()},
    uMix:{value:weights},uTime:{value:0},uPixel:{value:1},uTurn:{value:.3},uTilt:{value:0},uAlbum:{value:0},
    uSpin:{value:0},uSweep:{value:1},uScale:{value:scale},uStretch:{value:1},
    uOpen:{value:0},uGiftTime:{value:-1},uResolution:{value:1},uSnowPixel:{value:new Vector2()},
    uPulse:{value:1},uBeat:{value:0},uBloom:{value:0},uHeartScale:{value:heartScale},uLight:{value:lightTexture()}
  };
  const tint=setColors(uniforms);
  const sky=new Group();
  scene.add(sky);
  const showSky=addSky(sky,uniforms);
  const valley=addValley(scene,uniforms);
  const showGround=addSnowfield(scene,uniforms,input);
  const lightPhoto=addLightPhoto(scene,container,uniforms,motion);
  const lights=new Points(geometry,new ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:glow,
    transparent:true,depthWrite:false,blending:AdditiveBlending
  }));
  lights.frustumCulled=false;
  lights.renderOrder=1;
  group.add(lights);
  const animateParcels=addParcels(group,presentTips,photoTips,trinkets,uniforms);
  const sleigh=createSleigh(sky,group,camera,uniforms);
  const magic=addMagic(scene,uniforms,sleigh);
  let turn=.3, spin=.3, velocity=0, previous=0, nextFrame=0;
  let palmTargetX=0, palmTargetY=0, palmX=0, palmY=0;
  let targetZoom=1, palmZoom=1, zoom=1, basePixel=1;
  let pixelsPerUnit=1, width=0, height=0, resolution=1, maxResolution=1;
  let frameCount=0, frameTime=0, smoothWindows=0;
  let wide=false;
  const heartPhotos=container.parentNode.querySelector(".heart-photos");
  const page=container.closest(".page");
  const keepsake=document.getElementById("keepsake");
  let guideSpace=0, guideFit=0;
  new ResizeObserver(([entry])=>{
    const h=entry.target.offsetHeight;
    guideSpace=h ? h+9 : 0;
    page.style.setProperty("--guide-space",guideSpace+"px");
  }).observe(page.querySelector("#gestures"));
  const projection=new Vector3();
  let thumbnails=[];
  const finger=document.getElementById("finger");
  const orbAim=targetLock();
  function aim(tip,reset=false) {
    const now=performance.now();
    if (reset || albumOpen || (orbAim.locked && now>orbAim.until)) {
      orbAim.locked?.img.removeAttribute("data-aim");
      orbAim.reset();
    }
    if (!tip || albumOpen) {
      finger.hidden=true;
      return !!orbAim.locked;
    }
    // Mirror the front camera. Leave room on all sides for the fingertip.
    const x=width*Math.max(0,Math.min(1,.5+(.5-tip.x)*1.55));
    const y=height*Math.max(0,Math.min(1,.5+(tip.y-.40)*1.6));
    if (options.trail) {
      lastTip=now;
      trace(x/width*2-1,1-y/height*2,true);
      if (sketch(x/width*2-1,1-y/height*2,"hand")) {aim(null,true);return false;}
    }
    const previous=orbAim.locked;
    const snap=orbAim.point(thumbnails,x,y,Math.max(42,Math.min(width,height)*.11),now);
    finger.hidden=false;
    finger.style.transform="translate3d("+snap.x+"px,"+snap.y+"px,0) translate(-50%,-50%)";
    if(previous!==orbAim.locked) {
      previous?.img.removeAttribute("data-aim");
      orbAim.locked?.img.setAttribute("data-aim","");
    }
    return !!orbAim.locked;
  }
  let transitionStart=0,transitionDuration=0,travelMs=0;
  let albumOpen=false;
  function placeThumbnails(time) {
    const n=thumbnails.length;
    const {x:tree,y:sky,z:love,w:ring}=weights;
    const hanging=.38*scale.x*pixelsPerUnit*group.scale.x/Math.max(25,pixelsPerUnit*scale.z*.405);
    // Keep photos in the same perspective and motion as the light particles.
    const drift=.14*Math.sin(time*.82);
    const visibility=(tree+sky+love+ring)*smoothStep((uniforms.uFilm.value-8.68)/1.24);
    const eye=camera.matrixWorldInverse.elements;
    thumbnails.forEach(({img,hx,hy,spread,angleOffset},i)=>{
      const tip=photoTips[i], angle=tip.angle+turn, r=tip.radius;
      const wave=Math.sin(time*1.3+i*4);
      const swing=.22*Math.sin(1.43*time+2.4*i)+.06*Math.sin(2.27*time+.888*i);
      const breeze=.033*.47*r*(Math.sin(time*1.08+tip.y*2.2)+.34*Math.sin(time*2.12+r*Math.sin(tip.angle)));
      const phase=i*2.4+spin*.63+palmX*.68;
      const xa=Math.cos(phase)*spread, ya=Math.sin(phase)*spread;
      const ringAngle=angleOffset+drift;
      const clearance=Math.max(0,Math.sin(ringAngle))**4;
      const depth=Math.sin(i*2.4+spin+palmX*.81)*3.65;
      projection.set(
        tree*(r*Math.cos(angle)+.34*Math.sin(swing)+.47*r*breeze)*scale.x+sky*xa*width/pixelsPerUnit*.41+love*hx*uniforms.uPulse.value*heartScale.x+ring*2.93*Math.cos(ringAngle)*(1+clearance)*scale.z,
        tree*(tip.y-.34*Math.cos(swing)+breeze)*scale.x+sky*ya*2.74+love*hy*uniforms.uPulse.value*heartScale.y+ring*(2.68*Math.sin(ringAngle)-.39*clearance)*scale.z+wave*.055*(1-tree),
        tree*r*Math.sin(angle)*scale.x+sky*depth+love*.28*heartScale.x+ring*(.64+.35*wave)*scale.z);
      projection.applyEuler(group.rotation).multiplyScalar(group.scale.x).add(group.position);
      const factor=cameraDistance/Math.max(2,-(eye[2]*projection.x+eye[6]*projection.y+eye[10]*projection.z+eye[14]));
      const size=(hanging*tree+(1-tree)*(.89+.46*sky+.05*wave+ring*.07+(1.-sky)*(factor-1))*(n>14 ? .83 : 1)*zoom)*factor;
      const visible=1-tree*Math.max(0,Math.min(1,.25-2*Math.sin(angle)));
      projection.project(camera);
      const x=(projection.x*width*.5).toFixed(1),y=(-projection.y*height*.5).toFixed(1);
      img.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${size.toFixed(3)})`;
      const orb=thumbnails[i];
      orb.x=width*(projection.x+1)*.5;
      orb.y=height*(1-projection.y)*.5;
      const nearCup=magic.shade(projection.x,projection.y,width/height);
      orb.alpha=(1-nearCup)*(1-uniforms.uGlobe.value)*visibility*visible*Math.min(1,.88+(factor-1)*2.6+love*.09+.10*ring+.08*sky)*(1-uniforms.uBloom.value)*(1-uniforms.uOpen.value);
      img.style.opacity=orb.alpha.toFixed(2);
      img.style.visibility=uniforms.uGlobe.value>.96 || uniforms.uOpen.value>.95 || visible<.03 || visibility<.04 ? "hidden" : "";
    });
  }
  function snowBudget() {
    const snowGroups=Math.min(maxSnowGroups,Math.round(23+width*height/17200));
    geometry.setDrawRange(0,modelCount+trailCount+Math.round(snowGroups*skyQuality)*snowStride);
    uniforms.uSkyQuality.value=skyQuality;
  }
  function resizeBuffer() {
    snowBudget();
    renderer.setDrawingBufferSize(width,height,resolution);
    uniforms.uResolution.value=resolution;
    basePixel=resolution*Math.max(.60,Math.min(1.85,pixelsPerUnit/94))*Math.max(.65,scale.x);
  }
  function resize(qualityChanged=false) {
    const {clientWidth:w,clientHeight:h}=container;
    if (!h || !w) return;
    const resized=width!==w || height!==h;
    width=w; height=h;
    uniforms.uSnowPixel.value.set(2/w,2/h);
    pixelsPerUnit=h/(2*half);
    wide=w/h>1.1;
    const room=w/pixelsPerUnit*(wide ? .272 : .46);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    const treeLimit=wide ? Math.min(.879,.999-109/h) : .653;
    scale.set(Math.min(room/2.26,treeLimit),1,Math.min(room/3.13,wide ? .88 : .72));
    // Keep space for the title and controls even on short screens.
    const reserved=wide ? Math.min(126,h*.30) : Math.min(290,h*.42);
    heartScale.x=Math.min(wide ? 1.20 : .82,w*(wide ? .098 : .148)/pixelsPerUnit);
    heartScale.y=Math.min(heartScale.x*(wide ? 1.2 : 1.32),wide ? 1.04 : .81,(h-reserved)/(5.94*pixelsPerUnit));
    uniforms.uStretch.value=w/h;
    updateTextSpan();
    const previousLimit=maxResolution;
    const {quality}=options;
    const smooth=quality==="smooth",ultra=quality==="ultra",sharp=quality==="sharp";
    const limit=smooth ? 1450000 : ultra ? 7100000 : sharp ? 4650000 : 3750000;
    const density=smooth ? 1.22 : ultra ? Math.min(3.2,Math.max(1.96,1.34*devicePixelRatio)) :
      Math.min(Math.max(sharp ? 1.55 : 1.35,devicePixelRatio),2.5);
    maxResolution=page.hasAttribute("data-recording") ? (Number(page.dataset.recording)||720)/w : Math.min(density,Math.sqrt(limit/(w*h)));
    resolution=Math.min(maxResolution,resolution*maxResolution/previousLimit);
    if (qualityChanged===true) {
      resolution=maxResolution;
      skyQuality=smooth || options.eco ? .6 : 1;
    }
    if (resized || qualityChanged===true || previousLimit!==maxResolution) {
      frameCount=frameTime=smoothWindows=0;
      resizeBuffer();
    }
    // The photo layout only changes with the album, not on every frame.
    const buttons=[...heartPhotos.querySelectorAll("button")];
    aim(null,true);
    const n=buttons.length, halfCount=Math.floor(n/2);
    thumbnails=buttons.map((img,i)=>{
      const offset=i/n, a=offset*circle;
      const arc=i<halfCount ? Math.PI*i/halfCount : Math.PI*(1+(i-halfCount)/(n-halfCount));
      const [hx,hy]=heart(n>8 ? arc+.23*Math.sin(2*arc) : a);
      return {img,hx,hy,spread:.30+.57*Math.sqrt(offset),angleOffset:a+Math.PI/n};
    });
    heartPhotos.style.setProperty("--card-width",Math.max(25,pixelsPerUnit*scale.z*.405)+"px");
    placeThumbnails(uniforms.uTime.value);
  }
  new ResizeObserver(resize).observe(container);
  resize();
  // Draw the tree and sleigh while the larger particle shader compiles.
  let layer=scene,activity;
  const start=()=>renderer.setAnimationLoop(renderFrame);
  if (renderer.extensions.has("KHR_parallel_shader_compile")) {
    layer=sky;
    heartPhotos.hidden=true;
    const pine=new Points(geometry,new ShaderMaterial({
      uniforms,vertexShader:openingPine,fragmentShader:glow,
      transparent:true,depthWrite:false,blending:AdditiveBlending
    }));
    pine.frustumCulled=false;
    pine.renderOrder=1;
    pine.onBeforeRender=()=>pine.matrixWorld.compose(group.position,group.quaternion,group.scale);
    sky.add(pine);
    const reveal=()=>{
      sky.remove(pine);
      pine.material.dispose();
      layer=scene;
      heartPhotos.hidden=false;
    };
    renderer.compileAsync(sky,camera,scene).then(start,start);
    renderer.compileAsync(scene,camera).then(reveal,reveal);
  } else start();
  function renderFrame(now) {
    if (document.hidden) return;
    const eco=options.eco && !page.hasAttribute("data-recording");
    const interval=1000/(eco ? 30 : 60);
    if (now+.8<nextFrame) return;
    if (now-nextFrame>interval) nextFrame=now;
    nextFrame+=interval;
    const frameMs=previous ? now-previous : interval;
    const elapsed=Math.min(frameMs/1000,.045);
    previous=now;
    // At 90 Hz, a healthy 60 fps alternates 11 and 22 ms frames. Measure the whole window.
    if (frameMs>=350 || page.hasAttribute("data-recording")) {
      frameCount=frameTime=smoothWindows=0;
    } else {
      frameTime+=frameMs;
      if (++frameCount===48 || frameTime>1050) {
        const fps=1000*frameCount/frameTime;
        if(!meter.hidden) meter.textContent=Math.round(fps)+" FPS";
        smoothWindows=fps>=(eco ? 28 : 57) ? smoothWindows+1 : 0;
        let next=resolution;
        // Reduce peripheral effects first. Keep letters, photos and the pine in focus.
        const low=eco ? 25 : options.quality==="ultra" ? 34 : options.quality==="sharp" ? 44 : 51;
        const skyLimit=eco || options.quality==="smooth" ? .60 : 1;
        if (fps<low*.72 && (resolution>maxResolution*.69 || skyQuality>.61)) {
          skyQuality=.60;
          next=Math.max(maxResolution*.66,resolution*.86);
          snowBudget();
        } else if (fps<low && skyQuality>.62) {
          skyQuality=Math.max(.60,skyQuality-.22);
          snowBudget();
        } else if (fps<low) next=Math.max(maxResolution*.66,resolution*.84);
        else if (smoothWindows>=3 && (resolution<maxResolution || skyQuality<skyLimit)) {
          if (resolution<maxResolution) next=Math.min(maxResolution,resolution+.12*maxResolution);
          else { skyQuality=Math.min(skyLimit,skyQuality+.2); snowBudget(); }
          smoothWindows=0;
        }
        if (next!==resolution) {
          resolution=next;
          resizeBuffer();
        }
        frameCount=frameTime=0;
      }
    }
    // Compilation and a background tab must not consume the whole transition.
    if (transitionDuration && layer===scene) {
      travelMs+=Math.min(65,Math.max(0,now-transitionStart));
      transitionStart=now;
    }
    const progress=transitionDuration ? Math.min(1,travelMs/transitionDuration) : 1;
    uniforms.uPhase.value=progress;
    const eased=progress*progress*(3-2*progress);
    weights.lerpVectors(origin,target,eased);
    const pace=motion.matches ? .29 : 1;
    uniforms.uSweep.value=motion.matches ? 0 : 1;
    const burst=!target.y && !motion.matches && progress<1 ?
      Math.sin(progress*Math.PI)**2*(1-target.x*(.46*origin.y+.64*origin.z)) : 0;
    const boom=motion.matches || now-explosion>850 ? 0 : Math.sin(Math.PI*(now-explosion)/850)**2;
    uniforms.uBloom.value=Math.max(burst,boom,uniforms.uBloom.value-elapsed*5);
    uniforms.uGlobe.value+=(Number(planet)-uniforms.uGlobe.value)*(1-Math.exp(-elapsed*5.2));
    if (!planet && uniforms.uGlobe.value<.001) uniforms.uGlobe.value=0;
    const time=uniforms.uTime.value+=elapsed*pace;
    if(orbAim.locked) orbAim.locked.img.style.setProperty("--hold",Math.max(0,(orbAim.until-now)/2900)+"turn");
    const wonder=uniforms.uWonder.value=options.wonder===undefined ? -1 : (now-options.wonder)/1000;
    uniforms.uSnowTime.value+=elapsed*pace*(wonder>0 && wonder<4 ? .045 : 1);
    gust*=Math.exp(-elapsed*2.6);
    uniforms.uWind.value+=gust*elapsed;
    const playing=page.dataset.play;
    const veil=playing==="parcels" ? .50 : playing && playing!=="finish" ? 1 : 0;
    uniforms.uVeil.value+=(veil-uniforms.uVeil.value)*(motion.matches ? 1 : 1-Math.exp(-elapsed*5.3));
    // Count the first visible snow as part of the opening, even while WebGL loads.
    // Run the flyover and tree assembly together, keeping the original shader cues.
    const intro=filmDone ? Math.max(0,Math.min(1,(now-filmStart)/2850)) : 1;
    if (filmDone && intro===1) filmDone();
    const film=uniforms.uFilm.value=filmDone ? 5.58+7.42*intro*(1.33-.33*intro) : 99;
    if (filmDone && film>10.86) page.removeAttribute("data-opening");
    const enabled=options.lens && !motion.matches;
    const lens=uniforms.uLens.value=enabled ? 1 : 0;
    tint(options.theme,motion.matches ? 1 : 1-Math.exp(-elapsed*6));
    showSky(options.sky);
    valley.visible=options.sky;
    uniforms.uSky.value=Number(options.sky);
    uniforms.uPair.value=motion.matches || now<=pairStart || now-pairStart>1310 ? 0 : (now-pairStart)/1310;
    uniforms.uTip.value=now-lastTip<370 ? 1 : 0;
    const arc=motion.matches || progress===1 ? 0 : Math.sin(Math.PI*progress);
    const bow=(origin.x*target.w+origin.w*target.x)*Math.min(1,1.30*arc*arc);
    const flowers=origin.w*target.z*Math.min(1,1.35*arc*arc);
    const iris=albumOpen && !motion.matches ? origin.z*target.y*smoothStep(progress/.18)*(1-smoothStep((progress-.23)/.27)) : 0;
    journey.set(bow,flowers,target.x ? 1-progress : progress,iris);
    const arcLight=arc*arc;
    uniforms.uPath.value.set(origin.x*target.z*Math.min(1,1.22*arcLight),
      origin.z*target.x*smoothStep((progress-.18)/.26)*(1-smoothStep((progress-.70)/.30))*uniforms.uSweep.value,
      origin.y*target.x*Math.min(1,1.33*arcLight),albumOpen ? origin.z*target.y*arcLight : 0);
    const inertia=1-Math.exp(-elapsed*20);
    const direction=target.x || target.z ? -1 : 1;
    dolly+=(lens*arc*(2.12*Math.sin(progress*circle)-.55+1.52*target.z)-dolly)*inertia;
    orbit+=(lens*arc*arc*direction*.72-orbit)*inertia;
    const approach=film<13 ? (1-smoothStep((film-8.24)/4.35))*smoothStep((film-5.62)/2.34)*lens : 0;
    const pan=orbit*.72+approach*.53+.042*lens*Math.sin(time*.39);
    const tilt=lens*(.10*arc*arc-.17*approach);
    const radius=cameraDistance-dolly+approach*2.25+lens*uniforms.uOpen.value*.42-2.55*lens*uniforms.uPath.value.w;
    camera.position.set(Math.sin(pan)*Math.cos(tilt),Math.sin(tilt),Math.cos(pan)*Math.cos(tilt)).multiplyScalar(radius);
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    wave.z=Math.max(0,Math.min(1,(now-waveStart)/720));
    wave.w=motion.matches ? 0 : smoothStep(wave.z/.12)*(1-smoothStep((wave.z-.24)/.76));
    uniforms.uShower.value=motion.matches || now<showerStart || now-showerStart>3100 ? 0 : (now-showerStart)/3100;
    uniforms.uRadiance.value=motion.matches || now<=lightStart || now-lightStart>2350 ? 0 : (now-lightStart)/2350;
    const active=options.trail && now-lastTouch<180 && !albumOpen && !motion.matches;
    const strength=active ? Math.min(1,.25+track[0].distanceTo(cursor)*11) : 0;
    uniforms.uTouch.value+=(strength-uniforms.uTouch.value)*(1-Math.exp(-elapsed*(active ? 21 : 5)));
    if (active || uniforms.uTouch.value>.01) {
      track[0].lerp(cursor,1-Math.exp(-elapsed*31));
      const follow=1-Math.exp(-elapsed*(now-lastTip<390 ? 17 : 22));
      for(let i=1;i<track.length;i++) track[i].lerp(track[i-1],follow);
    }
    turn=(turn+elapsed*.48*pace)%circle;
    spin+=elapsed*(.115*pace+velocity);
    velocity*=Math.exp(-elapsed*2.3);
    const smooth=1-Math.exp(-elapsed*6.8);
    uniforms.uAlbum.value+=(Number(albumOpen)-uniforms.uAlbum.value)*(1-Math.exp(-elapsed*3.5));
    palmX+=(palmTargetX-palmX)*smooth;
    palmY+=(palmTargetY-palmY)*smooth;
    const pointing=now-lastPointer<300 && !albumOpen && !motion.matches;
    const ease=1-Math.exp(-elapsed*(pointing ? 8 : 3.9));
    look.x+=((pointing ? cursor.x : options.tiltX||0)-look.x)*ease;
    look.y+=((pointing ? cursor.y : options.tiltY||0)-look.y)*ease;
    uniforms.uLook.value.set(look.x+palmX,look.y+palmY);
    uniforms.uTurn.value=turn;
    uniforms.uSpin.value=spin+palmX*1.45;
    uniforms.uTilt.value=palmY*.42;
    // Lock one heartbeat to each two beats, without jumping when audio starts.
    const bar=motion.matches ? null : musicPosition?.();
    rhythm+=elapsed*pace*(bar==null ? 4.4 : circle*.875);
    if (bar!=null) {
      const phase=bar*circle-rhythm;
      rhythm+=Math.atan2(Math.sin(phase),Math.cos(phase))*(1-Math.exp(-elapsed*2.8));
    }
    const beat=rhythm+.54;
    uniforms.uTempo.value=Math.pow(.5+.5*Math.cos(rhythm*2),6);
    uniforms.uAccent.value=motion.matches ? 0 : (musicPosition?.level?.() ?? (bar==null ? 0 : uniforms.uTempo.value));
    uniforms.uBeat.value=(beat/circle)%1;
    const pulse=Math.pow(.5+.5*Math.cos(beat-.54),13);
    const echo=Math.pow(.5+.5*Math.cos(beat-2.05),16);
    uniforms.uPulse.value=1+(.145*pulse+.087*echo-.036)*(motion.matches ? .24 : 1);
    if (origin.z>.5 && target.x && progress<.36 && !motion.matches)
      uniforms.uPulse.value+=.16*origin.z*Math.sin(progress*Math.PI/.36)**2;
    const ring=weights.w, love=weights.z;
    // A second tap or an early gesture waits for the box to finish assembling.
    const giftTime=uniforms.uGiftTime;
    if (giftTime.value>=0 && (progress===1 || giftTime.value>0)) giftTime.value+=elapsed;
    if (giftTime.value>unboxDuration || (!target.w && (ring===0 || giftTime.value===0))) giftTime.value=-1;
    const fraction=Math.max(0,Math.min(1,(giftTime.value-.16)/.41,(unboxDuration-giftTime.value)/.47));
    const open=uniforms.uOpen.value=ring*fraction*fraction*(3-2*fraction);
    twist+=(targetTwist-twist)*smooth;
    group.rotation.set(
      -.11*palmY-.14*look.y+ring*(.28+.08*Math.cos(time*.87))+love*.16*Math.cos(time*.84)+weights.x*.115*Math.sin(time*.68),
      -.26*orbit+.36*twist+.34*palmX+.31*look.x+ring*(.50+.36*Math.sin(time*.68+.65))*(1-.63*open)-love*.59*Math.sin(time*.91),
      twist+ring*.045*Math.sin(time*.7)+love*.042*Math.sin(time*.69));
    const ringFit=wide ? 1 : Math.min(1,(height-Math.min(310,height*.42))/(6.08*pixelsPerUnit*scale.z));
    // Ease the whole model above the open guide, leaving the snowfall full screen.
    focus+=(Number(page.hasAttribute("data-immersive") || wonder>=0)-focus)*(motion.matches ? 1 : 1-Math.exp(-elapsed*7));
    const covered=guideSpace ? Math.min(.28,Math.max(0,(guideSpace+85)/height-.15))*(1-focus) : 0;
    guideFit+=(covered*(1-weights.y)-guideFit)*(motion.matches ? 1 : 1-Math.exp(-elapsed*12));
    const fit=(1-.10*Math.max(Math.abs(palmX),Math.abs(palmY)))*(1-ring*(1-ringFit))*(1-guideFit);
    palmZoom+=(targetZoom-palmZoom)*(1-Math.exp(-elapsed*5.8));
    // Keep more headroom for the heart at the peak of a beat.
    zoom=palmZoom-Math.max(0,palmZoom-1)*(.52*love+.28*ring+.22*weights.y);
    zoom+=uniforms.uGlobe.value*(1+.16*(palmZoom-1)-zoom);
    const modelZoom=zoom*(1-open*(wide ? .27 : .18))*(1+focus*(wide ? .025 : .085)*(1-weights.y));
    group.scale.setScalar(fit*modelZoom);
    uniforms.uPixel.value=basePixel*modelZoom;
    const center=wide ? Math.max(.065,Math.min(.09,(1.85-width/height)*.13))*width*(1-weights.y) : 0;
    const heartCenter=wide ? Math.max(center,width*.075) : 0;
    const letters=1-weights.x-weights.y-love-ring;
    const shift=center+(heartCenter-center)*(weights.z+.76*ring)+letters*width*(wide ? .042 : 0);
    const lift=wide ? .05+Math.max(.018,Math.min(.06,56/height-.05))*(weights.z+ring) : -.039*(1-weights.z-ring);
    const stage=film<13 ? smoothStep((film-7.6)/3.65) : 1;
    camera.setViewOffset(width,height,-shift*(1-focus)*stage,height*(lift*(1-focus)*stage+guideFit*.39),width,height);
    const followX=wide ? Math.min(1.1,width/pixelsPerUnit*.10) : width/pixelsPerUnit*.065;
    duoLift+=(liftTarget-duoLift)*smooth;
    group.position.set(palmX*followX,palmY*.40+duoLift-open*scale.z*.86,0);
    magic.update(elapsed,!motion.matches && !albumOpen && film>12);
    uniforms.uGiftFade.value+=(Number(page.dataset.surprise==="orb")-uniforms.uGiftFade.value)*inertia;
    showGround(camera,group,(1-uniforms.uBloom.value)*(1-uniforms.uAlbum.value)*smoothStep((film-5.4)/2.5));
    if (!playing || playing==="finish") placeThumbnails(time);
    if (!keepsake.hidden) {
      projection.copy(group.position).project(camera);
      const x=(projection.x*width*.5).toFixed(1);
      const y=(-projection.y*height*.5).toFixed(1);
      const s=(group.scale.x*(.65+.35*uniforms.uPulse.value)).toFixed(3);
      keepsake.style.transform="translate3d("+x+"px,"+y+"px,0) translate(-50%,-50%) scale("+s+")";
    }
    animateParcels(thumbnails.length);
    if (activity) activity(now,elapsed,width,height,time,sleigh);
    sleigh.draw(time,width,height,resolution,skyQuality,filmDone ? 1.55+7.5*intro : 99);
    if(layer===scene) lightPhoto.update(elapsed);
    renderer.render(layer,camera);
    if (arrival) { arrival.remove(); arrival=null; }
    afterFrame?.(renderer.domElement,now);
  }

  function smoothStep(t) {
    t=Math.max(0,Math.min(1,t));
    return t*t*(3-2*t);
  }

  function updateTextSpan() {
    uniforms.uTextSpan.value=Math.min((wide ? .50 : .86)*width/pixelsPerUnit,(wide ? 3.6 : 2.9)/wordRatio);
  }
  function endOpening() {
    filmDone=null;
    uniforms.uFilm.value=99;
    sleigh.fly(uniforms.uTime.value);
  }
  function morph(name) {
    const next=new Vector4(Number(name==="tree"),Number(name==="scatter"),Number(name==="heart"),Number(name==="gift"));
    if (target.equals(next)) return;
    aim(null,true);
    origin.copy(weights);
    target.copy(next);
    transitionStart=performance.now();
    travelMs=0;
    transitionDuration=motion.matches ? 320 : name==="text" ? 1030 : name==="heart" ? 990 : name==="scatter" ? (albumOpen ? 515 : 735) : origin.y>.4 ? 880 : origin.z>.45 ? 890 : 690;
  }
  let dragX;
  container.addEventListener("pointerdown", e=>{
    trace(e.clientX/width*2-1,1-e.clientY/height*2);
    if(e.isPrimary) {stroke=strokeTracker();sketch(cursor.x,cursor.y,"pointer");lastTip=performance.now();}
    if (target.y<.5 || page.dataset.play) return;
    dragX=e.clientX;
    container.setPointerCapture(e.pointerId);
  });
  container.addEventListener("pointermove",e=>{
    trace(e.clientX/width*2-1,1-e.clientY/height*2);
    if (e.isPrimary && e.buttons===1) {sketch(cursor.x,cursor.y,"pointer");lastTip=performance.now();}
    if (dragX===undefined) return;
    velocity=Math.max(-3,Math.min(3,(e.clientX-dragX)*.32));
    dragX=e.clientX;
  });
  const endDrag=()=>{dragX=undefined;};
  container.addEventListener("pointerup",endDrag);
  container.addEventListener("lostpointercapture",endDrag);
  return {
    aim,options,endOpening,lightPhoto,magic,
    attachPlay(mount) {activity=mount(scene,uniforms,sleigh);},
    globe(value) {planet=value;},
    explode() {planet=false;explosion=performance.now();},
    opening(done,startedAt=performance.now()) {
      filmStart=startedAt;
      filmDone=done;
      planet=false;
      magic.reset();
      uniforms.uFilm.value=5.58;
      uniforms.uGiftTime.value=-1;
      transitionDuration=0;
      target.set(1,0,0,0);
      weights.copy(target);
      origin.copy(target);
      pairStart=showerStart=waveStart=lightStart=-Infinity;
      aim(null,true);
    },
    write(text) {
      if (lastWord===text) return;
      lastWord=text;
      wordRatio=sampleWords(text,wordPoints);
      updateTextSpan();
    },
    pairHeart() {
      pairStart=performance.now();
      if (motion.matches) return;
      const stamp=uniforms.uTime.value+.76;
      sleigh.burst(.25,.33,stamp,5);
      sleigh.burst(.77,.37,stamp+.19,3);
      sleigh.burst(.49,.24,stamp+.39,5);
      if (target.z && travelMs<transitionDuration) transitionDuration=1030;
      showerStart=pairStart+420;
    },
    get aimed() { return orbAim.locked && performance.now()<orbAim.until ? thumbnails.indexOf(orbAim.locked) : undefined; },
    capture(callback) { afterFrame=callback; },
    reset() {
      magic.reset();
      planet=false;
      explosion=-Infinity;
      weights.copy(target);
      origin.copy(target);
      transitionDuration=0;
      uniforms.uSnowTime.value=uniforms.uTime.value=uniforms.uAlbum.value=uniforms.uBloom.value=uniforms.uTouch.value=0;
      uniforms.uGiftTime.value=-1;
      palmX=palmY=dolly=orbit=velocity=guideFit=targetTwist=twist=0;
      pairStart=lastTip=-Infinity;
      palmTargetX=palmTargetY=liftTarget=duoLift=0;
      palmZoom=targetZoom=1;
      turn=spin=.3;
      waveStart=lightStart=showerStart=lastTouch=lastPointer=-Infinity;
      look.set(0,0);
      sleigh.fly(0);
    },
    fly() { sleigh.fly(uniforms.uTime.value); },
    firework(x,y,delay=0) { if(!motion.matches) sleigh.burst(x,y,uniforms.uTime.value+delay); },
    meteors() { showerStart=performance.now(); },
    illuminate() { lightStart=performance.now(); },
    gust(direction) {if(!motion.matches) gust=direction*1.4;},
    onStar(x,y) {
      if (weights.x<.92 || albumOpen) return false;
      projection.set(0,2.91*scale.x,0).applyEuler(group.rotation).multiplyScalar(group.scale.x).add(group.position).project(camera);
      return Math.hypot(x-width*(projection.x+1)/2,y-height*(1-projection.y)/2)<Math.max(31,pixelsPerUnit*scale.x*.44);
    },
    snapshot() {
      renderer.render(scene,camera);
      return renderer.domElement;
    },
    get openingGift() { return uniforms.uGiftTime.value>=0; },
    openGift(surprise=false) {
      if (target.w && !albumOpen && uniforms.uGiftTime.value<0) {
        effect("gift");
        sleigh.surprise(surprise);
        uniforms.uGiftTime.value=0;
      }
    },
    mode(name) {
      if (!albumOpen) morph(name);
    },
    album(open) {
      albumOpen=open;
      morph(open ? "scatter" : container.closest(".page").dataset.mode);
    },
    orient(x,y,scale,rotation=0,duo=false) {
      liftTarget=duo ? .81*Math.min(1,Math.max(-1,y*1.4)) : 0;
      if (albumOpen && !motion.matches) {
        const album=document.getElementById("album");
        album.style.setProperty("--tilt-x",(-y*11).toFixed(2)+"deg");
        album.style.setProperty("--tilt-y",(x*15).toFixed(2)+"deg");
      }
      targetTwist=rotation;
      if (!finger.hidden || (orbAim.locked && performance.now()<orbAim.until)) return;
      if (scale!==undefined) trace(x,y,true);
      targetZoom=scale??1;
      palmTargetX=Math.max(-1,Math.min(1,x*1.4));
      palmTargetY=Math.max(-1,Math.min(1,y*1.4));
    },
    resize
  };
}
