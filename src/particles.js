import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, Group, LinearFilter,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer
} from "three";
import {addParcels} from "./parcels.js";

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

function makeParticles() {
  const rng=seededRandom(1209);
  const signed=()=>rng()*2-1;
  const choose=items=>items[Math.floor(rng()*items.length)];
  const count=23500;
  const data={
    position:new Float32Array(count*3), aCloud:new Float32Array(count*3),
    aHeart:new Float32Array(count*4), aRing:new Float32Array(count*3),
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
    if (kind>=3 && kind<=5) {
      // Rolled bow loops, hanging ribbon ends and a raised centre knot.
      const side=i%2 ? 1 : -1, u=rng(), fold=signed(), jitter=signed()*.025;
      if (i<19170) {
        data.aRing.set([v*.14,2.17+fold*.16,.94+u*.08],i*3);
      } else if (i<19550) {
        data.aRing.set([side*(.08+.42*u+v*.13),2.15-u*.67+.10*Math.abs(v),.74+.13*Math.sin(5*u)+jitter],i*3);
      } else {
        const f=Math.PI*v;
        data.aRing.set([side*(.06+.74*u),2.17+.19*u+(.09+.28*u)*Math.sin(f),.68+.24*Math.cos(f)+jitter],i*3);
      }
    } else {
      // Tube angle, radius seed and cross-section angle for the particle torus.
      data.aRing.set([angle,v,rng()*circle],i*3);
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
  attribute vec3 aCloud,aRing,aColor;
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
  vec3 wreathPosition(float kind, out vec3 tint, out float light) {
    if (kind>=3. && kind<=5.) {
      tint=aRing.z>.935 ? vec3(1.,.61,.17) : mix(vec3(.75,.005,.06),vec3(1.,.17,.24),smoothstep(.6,.93,aRing.z));
      light=1.3+.51*sin(aRing.x*13.+uTime*2.);
      return aRing;
    }
    float a=aRing.x+.14*uTime;
    float sweep=pow(.5+.5*cos(3.*a-3.3*uTime),8.);
    float phi=aRing.z+.68*uTime+2.*a;
    float radius=.63*sqrt(.5+.5*aRing.y);
    bool ribbon=kind==2. || kind==6.;
    if(ribbon) {
      phi=6.*a-1.52*uTime+(kind==2. ? 0. : 3.14159);
      radius=.68+aRing.y*(.013+.09*aCloud.x*aCloud.x);
    } else if(kind==1.) {
      radius=.65;
    }
    vec2 dir=vec2(cos(a),sin(a));
    vec3 normal=vec3(dir*cos(phi),sin(phi));
    vec3 eyeNormal=mat3(modelViewMatrix)*normal;
    float facing=smoothstep(-.38,.78,eyeNormal.z);
    float lit=.5+.5*dot(eyeNormal,vec3(-.53,.65,.54));
    tint=mix(vec3(.02,.38,.18),vec3(.18,1.,.78),lit*lit);
    light=(.39+1.32*facing)*(.77+lit+.72*sweep);
    if(ribbon) {
      tint=kind==2. ? vec3(1.,.58,.13) : vec3(1.,.055,.18);
      tint=mix(tint,vec3(1.,.94,.64),sweep*.86);
      light=(.12+1.84*facing)*(1.+.83*sweep);
    } else if(kind==1.) {
      tint=aStyle.z<3.8 ? vec3(1.,.68,.2) : vec3(1.,.08,.19);
      light=.35+1.7*facing;
    } else if(aStyle.z<.7) {
      // Two comet trails skim outside the torus, dipping behind it each orbit.
      a+=uTime*.76;
      float tail=fract(aRing.x/3.14159);
      float spread=.015+tail*.26;
      tint=mix(vec3(1.,.69,.21),vec3(.19,.98,1.),tail);
      light=4.*(1.-tail)*(1.-tail);
      return vec3(vec2(cos(a),sin(a))*(2.9+spread*aRing.y),1.06*sin(2.*a-uTime)+aCloud.z*spread);
    }
    vec3 p=vec3(2.1*dir,0.)+radius*normal;
    if(p.y>1.67 && abs(p.x)<.83) light*=.36+.64*smoothstep(.55,.83,abs(p.x));
    return p;
  }
  vec3 heartPosition(float kind, out vec3 tint, out float shine) {
    float t=aHeart.w;
    float phase=4.*t-2.2*uTime;
    float r=sqrt(.5+.5*aHeart.z);
    float z=aCloud.z*(1.8-r*r);
    float ripple=1.-smoothstep(.0,.14,abs(r-1.42*uBeat));
    float rose=.5+.5*sin(t*2.+r*4.-uTime+aCloud.x);
    tint=mix(vec3(1.,.045,.13),vec3(.95,.15,.69),rose);
    tint=mix(tint,vec3(1.,.63,.32),.77*ripple);
    shine=.64+.86*r*r+1.6*ripple;
    if (kind==2. || kind==6.) {
      // Two threads of light weave in and out of the heart's surface.
      float twist=phase+(kind==2. ? 0. : 3.14159);
      float chase=pow(.5+.5*cos(3.*t-3.1*uTime),12.);
      r=.955+.055*sin(twist)+aHeart.z*(.003+.042*aCloud.x*aCloud.x);
      z=.39*cos(twist)+.13*aCloud.z;
      tint=kind==2. ? vec3(1.,.6,.19) : vec3(1.,.085,.38);
      tint=mix(tint,vec3(1.,.88,.64),chase*.86);
      shine=1.14+.45*cos(twist)+1.85*chase;
    } else if(kind>=3. && kind<6.) {
      // Embers peel away on the beat and fade before the next pulse.
      float age=fract(uBeat+.18*aHeart.z);
      r=.94+age*(.25+.64*abs(aCloud.y));
      z=aCloud.z*(.44+2.*age);
      tint=mix(vec3(1.,.07,.26),vec3(1.,.77,.32),.5+.5*aHeart.z);
      shine=3.*smoothstep(.0,.08,age)*(1.-age);
    } else {
      r+=.035*sin(phase+4.*r)+.015*ripple;
      if(kind==1.) tint=mix(vec3(1.,.29,.46),vec3(1.,.95,.66),.58+.42*aCloud.y);
    }
    vec3 p=vec3(aHeart.xy*r*uPulse,z);
    p.xz=rotation(.23*sin(.91*uTime))*p.xz;
    p.yz=rotation(.09*cos(.84*uTime))*p.yz;
    return p*vec3(uHeartScale,uScale.z);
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
    if (w.x>0.) p+=treePosition(kind,wave)*w.x;
    if (w.y>0.) p+=cloudPosition()*w.y;
    vec3 heartColor=vec3(0.);
    float heartLight=1.;
    if (w.z>0.) p+=heartPosition(kind,heartColor,heartLight)*w.z;
    vec3 wreath=vec3(0.);
    float ringLight=1.;
    if (w.w>0.) p+=wreathPosition(kind,wreath,ringLight)*w.w*uScale.z;
    if (motion>.0) {
      p.xz=rotation(motion*(1.46+.59*sin(aStyle.z)))*p.xz;
      p.y+=motion*.92*sin(aStyle.z+p.x);
      p+=motion*aCloud;
    }

    float reveal=uSweep>.0 ? smoothstep(.0,1.2,uTime+.09) : 1.;
    if (kind==7.) {
      p=aCloud*vec3(5.7*uStretch,6.,6.);
      p.xy+=vec2(.43*sin(aStyle.z+uTime*.34),.62*cos(uTime*.29+position.y));
    }
    else p+=aCloud*(1.-reveal)*2.7;
    vec4 view=modelViewMatrix*vec4(p,1.);
    if(kind==7.) view=mix(view,viewMatrix*vec4(p,1.),uMix.w);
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
    float front=smoothstep(-2.,1.7,mix(p.z,view.z+15.,w.w));
    float dim=.35+.53*front+.59*flash;
    float size=aStyle.x;
    vec3 starlight=mix(vec3(.39,.63,1.),vec3(1.,.69,.29),.55+.45*sin(aStyle.z*2.1));
    if (kind==1.) starlight=mix(vec3(1.,.28,.49),vec3(1.,.76,.3),.62+.38*sin(aStyle.z));
    vColor=aColor*w.x+starlight*w.y+heartColor*w.z+wreath*w.w;
    vPower=aStyle.y*dim;
    vKind=kind;
    vAngle=aStyle.z+uTime*.23;
    vFlare=0.;
    if(kind==7.) {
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
      if(kind>=3. && kind<6.) size*=1.+1.24*w.w;
      if(kind==3.) vPower+=w.x*.74;
      size*=(1.+.35*flash)*(1.-.19*w.y);
      vPower*=1.-.24*w.y+.18*w.w;
    }
    if(kind==2. && w.x>0.) {
      float path=position.y*3.1*w.x;
      float chase=pow(.5+.5*cos(path-uTime*3.8),9.);
      float gold=w.x;
      vColor=mix(vColor,vec3(1.,.58+.32*chase,.16+.36*chase),gold);
      size*=1.+gold*(.16+.45*chase);
      vPower*=1.+gold*(.08+.71*chase);
    }
    if(w.z>0. && kind!=7. && kind!=4.) {
      size*=1.+w.z*(kind==2. ? .86 : kind==6. ? .34 : .17);
      vPower*=mix(1.,heartLight,w.z);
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
    if(kind!=7. && w.w>0.) {
      size*=1.+w.w*(.56*(depth-1.)+(kind==2. ? .75 : kind==6. ? .37 : .09));
      vPower*=mix(1.,ringLight,w.w);
    }
    if(burst>0.) {
      vec3 spark=mix(vec3(1.,.08,.32),vec3(1.,.83,.44),.5+.5*sin(aStyle.z*7.+uTime*3.));
      vColor=mix(vColor,spark,burst);
      vPower=mix(vPower,aStyle.y*(.85+flash),burst);
      size=mix(size,kind==1. ? aStyle.x*1.55 : min(12.,aStyle.x*1.85),burst);
    }
    vPower*=1.+motion*.98;
    vPower*=.18+.82*reveal;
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

export function createParticles(container) {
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
  let turn=.3, spin=.3, velocity=0, previous=0, nextFrame=0;
  let palmTargetX=0, palmTargetY=0, palmX=0, palmY=0;
  let pixelsPerUnit=1, width=0, height=0, resolution=1, maxResolution=1, frameCount=0, lateFrames=0;
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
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
      const ringAngle=a+Math.PI/n+.075*Math.sin(time*.82);
      const depth=Math.sin(i*2.4+spin+palmX*.81)*3.65;
      projection.set(
        tree*r*Math.cos(angle)*scale.x+sky*xa*width/pixelsPerUnit*.41+love*hx*uniforms.uPulse.value*heartScale.x+ring*2.72*Math.cos(ringAngle)*scale.z,
        tree*(4.87*h-2.3)*scale.x+sky*ya*2.74+love*hy*uniforms.uPulse.value*heartScale.y+ring*2.72*Math.sin(ringAngle)*scale.z+wave*.055,
        tree*r*Math.sin(angle)*scale.x+sky*depth+love*(.3-hx*.22*Math.sin(time*.91))+ring*(.44+.24*wave)*scale.z);
      projection.applyEuler(group.rotation).multiplyScalar(group.scale.x);
      const factor=15/(15-projection.z);
      const size=(.89+.46*sky+.05*wave+ring*(.07+1.45*(factor-1)))*factor*(n>14 ? .83 : 1);
      projection.project(camera);
      const x=(projection.x*width*.5).toFixed(1),y=(-projection.y*height*.5).toFixed(1);
      img.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${size.toFixed(3)})`;
      img.style.opacity=(Math.min(1,.82+(factor-1)*2+love+.16*ring+.13*sky)*(1-uniforms.uBloom.value)).toFixed(2);
    });
  }
  function resizeBuffer() {
    renderer.setPixelRatio(resolution);
    renderer.setSize(width,height,false);
    uniforms.uPixel.value=resolution*Math.max(.60,Math.min(1.85,pixelsPerUnit/94))*Math.max(.65,scale.x);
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
    heartScale.y=Math.min(heartScale.x*1.2,wide ? 1.04 : .77,(h-(wide ? 126 : 330))/(5.94*pixelsPerUnit));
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
    uniforms.uBloom.value=target.z && !motion.matches && progress<1
      ? Math.sin(progress*Math.PI)**2
      : Math.max(0,uniforms.uBloom.value-elapsed*3);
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
    uniforms.uPulse.value=1+.031*Math.pow(.5+.5*Math.cos(beat),5)+.01*Math.sin(beat*2-1.6);
    const ring=weights.w;
    group.rotation.set(-.09*palmY+ring*(-.26+.21*Math.cos(time*.87)),.34*palmX+ring*.68*Math.sin(time*.78+.65),ring*.11*Math.sin(time*.7));
    const wide=desktop.matches;
    const ringFit=wide ? 1 : Math.min(1,(height-310)/(6.08*pixelsPerUnit*scale.z));
    const fit=(1-.10*Math.max(Math.abs(palmX),Math.abs(palmY)))*(1-ring*(1-ringFit));
    group.scale.setScalar(fit);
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
    renderer.render(scene,camera);
  });

  function morph(name) {
    const next=new Vector4(Number(name==="tree"),Number(name==="scatter"),Number(name==="heart"),Number(name==="wreath"));
    if (target.equals(next)) return;
    origin.copy(weights);
    target.copy(next);
    transitionStart=performance.now();
    transitionDuration=motion.matches ? 320 : name==="heart" ? 1950 : name==="scatter" ? 1380 : origin.y>.4 ? 1780 : 1170;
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
    orient(x,y) {
      palmTargetX=Math.max(-1,Math.min(1,x*1.4));
      palmTargetY=Math.max(-1,Math.min(1,y*1.4));
    },
    resize
  };
}
