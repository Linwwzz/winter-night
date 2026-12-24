import {AdditiveBlending,BufferAttribute,BufferGeometry,Points,ShaderMaterial} from "three";
import {colorShader} from "./palette.js";

const gold=[1,.61,.11],pearl=[1,.93,.70],red=[1,.017,.045],mint=[.08,1,.63],ice=[.46,.87,1];
const tau=2*Math.PI;

export function addParcels(group,presentTips,photoTips,trinkets,uniforms) {
  // Strings, packages and ornaments are all point samples in the same draw.
  const offsets=[],mounts=[],colors=[],motion=[];
  function mount({angle,radius,y},phase,type) {
    return (x,h,z,tint,w=1)=>{
      offsets.push(x,h,z);
      mounts.push(angle,radius,y);
      colors.push(...tint,w);
      motion.push(phase,type);
    };
  }
  const cord=(point,length)=>{
    for (let j=0;j<15;j++) point(0,-length*j/15,0,gold,.53);
  };
  const shades=[red,mint,gold,ice,red,gold,mint,red];
  presentTips.forEach((tip,i)=>{
    const p=mount(tip,i*2.2,1);
    cord(p,.15);
    const size=[.29,.23,.20,.22,.24,.19,.25,.24][i];
    for(let j=0;j<520;j++){
      const side=j%5,u=(j*.618034)%1-.5,v=(j*.716717)%1-.5;
      const across=side<2 ? u : side===4 ? v : side===2 ? .5 : -.5;
      const depth=side<2 ? side===0 ? .5 : -.5 : u;
      const top=side===4;
      const band=Math.abs(u)<.069 || top && Math.abs(v)<.069;
      const lip=!top && v>.28 && v<.36;
      p(size*across,-.19+size*(top ? 0 : v-.5)*.86,size*depth,
        band ? pearl : lip ? gold : shades[i],band || lip ? .91 : .51);
    }
    for (let j=0;j<54;j++){
      const a=j*tau/27;
      p((j<27 ? 1 : -1)*size*.16*(1+Math.cos(a)),-.16+size*.092*Math.sin(a),.01,gold,.91);
    }
  });
  trinkets.forEach((tip,i)=>{
    const type=i%3,p=mount(tip,1.6*i+.55,0);
    cord(p,.095);
    if (type===0) {
      // Flaring bell, raised hem and a round clapper.
      for (let j=0;j<265;j++){
        const t=j<72 ? .98 : (j*.438417)%1,a=j*2.39996;
        const r=.072*Math.sqrt(1-(1-t)**2)+.052*t**5;
        p(Math.cos(a)*r,-.10-.188*t,Math.sin(a)*r,j<72 ? pearl : gold,j<72 ? .86 : .49);
      }
      for(let j=0;j<28;j++)p(.027*Math.sin(j*2.4),-.303+.023*Math.cos(j*2.4),.001,gold,.89);
    } else if (type===1) {
      for(let j=0;j<190;j++){
        const t=j/190,a=Math.PI*Math.min(t/.45,1),b=j*2.4;
        const r=.064+.020*Math.cos(b);
        const x=.03+Math.cos(a)*r,y=.174-Math.sin(a)*r+Math.max(0,t-.45)*.37;
        p(x-.29*(y-.10),-y,.021*Math.sin(b),Math.floor(9.6*t)%2 ? pearl : red,.94);
      }
    } else {
      for(let k=0;k<6;k++){
        const a=k*tau/6;
        for(let j=1;j<22;j++) {
          const t=j<=12 ? .011*j : .072+.008*((j-13)%5),h=j<=12 ? 0 : (j<18 ? 1 : -1)*.009*(1+(j-13)%5);
          p(t*Math.cos(a)-h*Math.sin(a),-.23+t*Math.sin(a)+h*Math.cos(a),0,j%3 ? ice : pearl,.87);
        }
      }
    }
  });
  const fixed=offsets.length/3;
  photoTips.forEach((tip,i)=>cord(mount(tip,2.4*i,2),.164));
  const geo=new BufferGeometry();
  for (const [key,data,n] of [["position",offsets,3],["pin",mounts,3],["tint",colors,4],["sway",motion,2]])
    geo.setAttribute(key,new BufferAttribute(new Float32Array(data),n));
  const ornaments=new Points(geo,new ShaderMaterial({
    uniforms,transparent:true,blending:AdditiveBlending,depthWrite:false,
    vertexShader:`${colorShader}
      uniform float uTurn,uTime,uPixel,uAccent,uFilm,uBloom,uWonder;
      uniform vec4 uMix;
      uniform vec3 uScale;
      attribute vec3 pin;
      attribute vec4 tint;
      attribute vec2 sway;
      varying vec4 shade;
      void main(){
        float a=pin.x+uTurn;
        float front=smoothstep(-.16,.36,sin(a));
        float swing=.22*sin(uTime*1.43+sway.x)+.06*sin(uTime*2.27+sway.x*.37);
        float yaw=sway.y==1. ? a+.54 : .43*cos(1.6*uTime+sway.x);
        vec3 p=position;
        p.xz=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*p.xz;
        p.xy=mat2(cos(swing),sin(swing),-sin(swing),cos(swing))*p.xy;
        p+=vec3(pin.y*cos(a),pin.z,pin.y*sin(a));
      float reach=pin.y*.47;
      float breeze=sin(uTime*1.08+pin.z*2.2)+.34*sin(uTime*2.12+pin.y*sin(pin.x));
      p.xy+=vec2(reach*reach,reach)*.033*breeze;
        vec4 eye=modelViewMatrix*vec4(p*uScale.x,1.);
        gl_Position=projectionMatrix*eye;
        float wave=pow(.5+.5*cos(pin.z*3.-3.6*uTime+sway.x*.32),7.);
        float flare=pow(.5+.5*sin(uTime*3.2+float(gl_VertexID)),5.);
        float lit=front*smoothstep(.49,.96,uMix.x)*smoothstep(8.22,9.7,uFilm)*(1.-uBloom);
        lit*=1.-smoothstep(.5,1.52,uWonder)*(1.-smoothstep(4.,5.,uWonder));
        shade=vec4(palette(tint.rgb),lit*tint.a*(.68+.54*wave+.48*flare+.16*uAccent));
        gl_PointSize=max(1.,uPixel*(sway.y==2. ? 2.45 : 3.25+.95*flare)*15./-eye.z);
      }`,
    fragmentShader:`varying vec4 shade;
      void main(){
        vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(shade.rgb,shade.a*exp(-12.*dot(d,d)));
      }`
  }));
  ornaments.frustumCulled=false;
  ornaments.renderOrder=2;
  group.add(ornaments);
  return photoCount=>{
    ornaments.visible=uniforms.uMix.value.x>.49 && uniforms.uFilm.value>8.2;
    geo.setDrawRange(0,fixed+15*photoCount);
  };
}
