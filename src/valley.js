import {AdditiveBlending,BufferAttribute,BufferGeometry,Points,ShaderMaterial} from "three";
import {colorShader} from "./palette.js";

// Ridges, blue firs and lit cottages occupy different depths below the aurora.
export function addValley(scene,uniforms) {
  let seed=531;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const positions=[],attrs=[];
  function point(x,y,z,size,light,warm=0) {
    positions.push(x,y,z);
    attrs.push(size,light,warm,random());
  }
  const peaks=[[-1.15,.02],[-.96,.18],[-.87,.11],[-.71,.235],[-.57,.10],[-.44,.135],[-.18,-.035],
    [.2,-.08],[.52,.09],[.62,.035],[.81,.25],[.95,.13],[1.035,.19],[1.2,.09]];
  // Use a shallow bank of facets rather than uniformly filling the range.
  for (let i=0;i<8500;i++) {
    const j=Math.floor(random()*(peaks.length-1));
    const [a,h]=peaks[j],[b,k]=peaks[j+1];
    const f=random(),x=a+(b-a)*f;
    const edge=-.55+h+(k-h)*f+.011*Math.sin(x*93)+.006*Math.cos(x*213)+.003*Math.sin(x*420);
    const cut=random()**2*.235;
    const sun=.6+.4*Math.cos((x+.09*cut)*182+Math.cos(x*32)*7);
    const shade=(k>h ? .51 : .92)*(.22+.78*sun);
    point(x+cut*(.15+.45*sun),edge-cut,.13,1.4+random()*2.6,(.30+random()*.55)*shade*Math.exp(-13*cut));
  }
  for (const side of [-1,1]) {
    for(let i=0;i<1250;i++){
      const t=random(), x=side*(.16+.99*t);
      point(x,-.746+.057*t+.011*Math.cos(9*x)-.09*random()**3,.38,1.3+random()*3.2,.09+.28*random());
    }
    function pine(x,y,h,z) {
      for (let i=0;i<55;i++) {
        const t=random(), d=.28*h*(1-t)*(.55+.45*(1-(t*5%1)));
        point(x+(random()*2-1)*d,y+t*h,z,1.5+random()*2.4,.16+random()*.43);
      }
    }
    for (let i=0;i<37;i++) {
      const x=side*(.36+.72*random());
      pine(x,-.725+.057*Math.abs(x),.044+.096*random(),.4);
    }
    function cabin(x,y,w) {
      const add=(dx,dy,d,b,warm)=>point(x+dx*w,y+dy*w,.58,d,b,warm);
      for(let i=0;i<150;i++) {
        const t=random()*2-1;
        const slope=1.10-.55*Math.abs(t);
        add(t*.68,slope+random()*.10,1.9,.38+.38*random(),0);
        add(t*.57,random()*.64,1.6,.075,.87);
        if(i%5===0) add(.28+random()*.095,.83+random()*.36,1.6,.23,.67);
        if(i%4===0) add(t*.65,random()*.085,1.7,.45,0);
        if(i%3===0) add(t*.59,slope-.047,2.5,.27,1);
      }
      for(const m of [-.29,.27]) {
        add(m,.33,25,.6,1);
        for(let i=0;i<18;i++) add(m+(random()-.5)*.17,.22+random()*.20,2.2,.82,1);
      }
      add(.02,.67,6,1,1);
      for(let i=0;i<10;i++) add(.30-.017*i+.09*random(),1.18+i*.046,6+i,.04,0);
    }
    const x=side*(side<0 ? .768 : .827),y=-.695;
    cabin(x,y,.082);cabin(x-side*.114,y+.021,.043);cabin(x+side*.11,y+.009,.05);
    pine(x+side*.192,y-.044,.18,.73);
    for(let i=0;i<44;i++) {
      const t=random(),u=x-side*.35*t;
      point(u,y-.011+.025*Math.sin(t*5)-.035*random(),.62,2+4*random(),.31+.57*random(),1);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new BufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute("aLamp",new BufferAttribute(new Float32Array(attrs),4));
  const material=new ShaderMaterial({uniforms,depthWrite:false,depthTest:false,blending:AdditiveBlending,transparent:true,
    vertexShader:`${colorShader}
      attribute vec4 aLamp;
      uniform float uSkyQuality,uTime,uFilm,uAlbum,uResolution,uStretch,uSky;
      uniform vec2 uLook;
      uniform vec4 uMix;
      varying vec4 shade;
      void main() {
        float z=position.z;
        float dx=.9*uLook.x+.1*sin(uTime*.24);
        vec2 p=position.xy;
        p.x+=.056*dx*z;
        p.y+=.017*uLook.y*z;
        float compact=1.-smoothstep(.65,1.57,uStretch);
        if(z>.25) {
          p.y=-.68+(p.y+.68)*mix(1.,max(.32,uStretch*.77),compact)+.076*compact;
          p.x+=.028*compact*sign(p.x);
        } else p.y+=.04*compact;
        float warmth=aLamp.z;
        float energy=.76+.24*sin(21.*aLamp.w+uTime*(1.1+aLamp.w));
        float opacity=aLamp.y*energy*smoothstep(5.8,8.4,uFilm)*(.36+.64*uSkyQuality);
        opacity*=uSky*(1.-.62*uAlbum)*(.65+.35*uMix.x)*(.48+.52*smoothstep(.22,.70,abs(p.x)));
        shade=vec4(mix(palette(vec3(.30,.63,1.)),vec3(1.,.49,.13),warmth),opacity);
        gl_Position=vec4(p,.998,1.);
        gl_PointSize=max(1.,aLamp.x*uResolution*mix(1.,.76,compact));
      }`,
    fragmentShader:`varying vec4 shade;
      void main() {
        vec2 uv=gl_PointCoord-.5;
        gl_FragColor=vec4(shade.rgb,shade.a*exp(-16.*dot(uv,uv)));
      }`
  });
  const valley=new Points(geometry,material);
  valley.frustumCulled=false;
  valley.renderOrder=-2;
  scene.add(valley);
  return valley;
}
