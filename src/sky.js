import {AdditiveBlending,BufferAttribute,BufferGeometry,DoubleSide,Mesh,Points,ShaderMaterial} from "three";

import {colorShader} from "./palette.js";

// Two folded translucent curtains. Their varying height and colour are computed
// on the vertices so we don't run a noise shader over every pixel of the screen.
export function addSky(scene,uniforms) {
  const bands=[],triangles=[];
  const columns=360,levels=9;
  for (let j=0;j<2;j++) for (let i=0;i<=columns;i++) {
    for (let k=0;k<=levels;k++) {
      const a=bands.length/3, b=a+levels+1;
      bands.push(i/columns,k/levels,j);
      if(i<columns && k<levels) triangles.push(a,b,a+1,b,b+1,a+1);
    }
  }
  function layer(data,vertexShader,fragmentShader,strip=false) {
    const geometry=new BufferGeometry();
    geometry.setAttribute("position",new BufferAttribute(new Float32Array(data),3));
    if (strip) geometry.setIndex(triangles);
    const material=new ShaderMaterial({uniforms,vertexShader,fragmentShader,side:DoubleSide,
      blending:AdditiveBlending,transparent:true,depthWrite:false,depthTest:false});
    material.forceSinglePass=true;
    const mesh=strip ? new Mesh(geometry,material) : new Points(geometry,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=strip ? -4 : -3;
    scene.add(mesh);
    return mesh;
  }
  const curtain=layer(bands,`${colorShader}
    uniform float uTime,uSky,uFilm,uAlbum,uAccent,uSkyQuality;
    uniform vec2 uLook;
    uniform vec4 uMix;
    varying vec4 shade;
    void main(){
      float side=position.z;
      float x=mix(position.x,1.-position.x,side), y=position.y;
      float t=uTime*.26+side*3.5;
      float p=x*7.+t;
      float fold=sin(p+sin(5.4*x-t)*1.4)+.44*cos(p*1.92-1.5*t);
      float w=x*45.+3.*sin(2.*p)+t*4.;
      float rays=.62+.17*sin(w*3.)+.12*sin(w*7.)+.09*sin(w);
      float base=.41+.18*fold+.18*sin(x*5.7-t*.37)+side*.16;
      float h=.63+.21*cos(1.82*p-t)+.1*sin(x*19.+t);
      float drift=sin(8.*x-t*1.3)+.35*sin(15.*x+t*.65);
      gl_Position=vec4(position.x*2.44-1.22+(.14*drift-.17)*y+.042*uLook.x,
        base+h*(y-.23)+.022*uLook.y,.9999,1.);
      vec3 mint=vec3(.02,.91,.60),ice=vec3(.05,.46,1.),lilac=vec3(.60,.23,1.);
      vec3 hue=mix(mint,ice,.5+.48*cos(4.*x+t+side));
      hue=mix(hue,lilac,smoothstep(.29,.90,y)*.86+side*.12);
      hue=mix(hue,vec3(.85,.11,.48),uMix.z*.52);
      vec3 colored=mix(uHues[1],uHues[0],.5+.5*cos(4.*x+t+side));
      hue=mix(hue,mix(colored,uHues[2],.42*y),uTint);
      float light=smoothstep(.0,.23,y)*pow(1.-y,2.1)*rays;
      float bright=mix(1.30,.84,smoothstep(5.,11.8,uFilm));
      shade=vec4(hue,light*bright*uSky*(1.-.68*uAlbum)*(.64+.36*uSkyQuality)
        *(1.-.25*side)*(.70+.23*fold+.14*uAccent));
    }`,`varying vec4 shade;void main(){gl_FragColor=shade;}`,true);
  // Stable independent positions, faint twinkling pinpoints, and long meteor tails.
  const field=[];
  for (let i=0;i<880;i++) field.push((i*.61803399)%1,(i*.754877666)%1,(i*.569840296)%1);
  for (let i=0;i<3;i++) for(let j=0;j<138;j++)field.push(j/138,i,2);
  const stars=layer(field,`${colorShader}
    uniform float uTime,uFilm,uResolution,uSky,uStretch,uSweep,uSkyQuality;
    uniform vec2 uLook;
    varying vec4 shade;
    varying float glint;
    void main() {
      float z=position.z;
      if(z<1.){
        vec2 p=position.xy*2.2-1.1;
        p+=(.01+.035*z)*vec2(uLook.x/max(.6,uStretch),uLook.y);
        p.y+=.013*sin(2.*z+uTime*.3);
        float spark=.5+.5*cos(123.*z+uTime*(.8+z*1.7));
        glint=step(.982,z);
        float bright=.28+.52*spark+.4*glint;
        gl_PointSize=uResolution*(1.2+2.35*z+glint*12.*spark);
        shade=vec4(mix(vec3(.42,.70,1.),vec3(1.,.87,.64),spark*z),
          bright*(.45+.45*z)*(.43+.57*uSky)*step(z*.74,uSkyQuality));
        gl_Position=vec4(p,.9997,1.);
      }else{
        float i=position.y, tail=position.x;
        bool first=uFilm<9.9 && i==0.;
        float cycle=uTime/(9.+i*3.6)+.37*i+.28;
        float n=floor(cycle);
        float seed=fract(.351+i*.385+n*.618);
        float t=(first ? (uFilm-5.58)*.26 : fract(cycle)*9.2)-tail*.23;
        float size=mix(.7,1.12,seed);
        float x=first ? 1.08-1.82*t : .1+1.36*seed-1.31*t;
        float y=first ? .97-1.02*t : 1.14-(.44+.54*seed)*t;
        y+=.045*t*t;
        float fuzz=fract(tail*2387.)-.5;
        gl_Position=vec4(x,y+.012*tail*tail*fuzz,.9995,1.);
        glint=tail==0. ? 1. : 0.;
        float light=(1.-tail)*(1.-tail)*smoothstep(.0,.09,t)*(1.-smoothstep(.63,1.,t));
        shade=vec4(mix(vec3(1.,.6,.18),vec3(.64,.86,1.),step(.5,i)),light*uSky*uSweep*(first ? 1.4 : .83));
        gl_PointSize=uResolution*size*(first ? 1.5 : 1.)*(glint>0. ? 36. : 1.2+5.3*(1.-tail)+fuzz);
      }
      shade.rgb=palette(shade.rgb);
    }`,`
    varying vec4 shade; varying float glint;
    void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float r=dot(p,p);
      float flare=glint*exp(-61.*min(p.x,p.y))*max(0.,1.-4.*r);
      gl_FragColor=vec4(shade.rgb,shade.a*(max(0.,1.-r*4.)*exp(-16.*r)+flare));
    }`);
  return visible=>{curtain.visible=visible;stars.visible=true;};
}
