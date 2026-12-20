import {AdditiveBlending,BufferAttribute,BufferGeometry,Points,ShaderMaterial,Vector3,Vector4} from "three";
import {colorShader} from "./palette.js";

// One shallow, perspective snowfield. Sample the existing model for a broken
// reflection, keeping the highlights attached to their moving source.
export function addSnowfield(scene,uniforms,input) {
  const ground=uniforms.uGround={value:new Vector4()};
  const radius=uniforms.uRadius={value:1};
  const count=7800,data=new Float32Array(3*count),source=new Float32Array(3*count),colors=new Float32Array(3*count);
  for (let i=0;i<count;i++) {
    const j=3*((i*9973)%20500);
    data.set([(i*.61803399)%1,(i*.4421339)%1,(i*.7548777)%1],3*i);
    source.set(input.position.subarray(j,j+3),3*i);
    colors.set(input.aColor.subarray(j,j+3),3*i);
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new BufferAttribute(data,3));
  geo.setAttribute("source",new BufferAttribute(source,3));
  geo.setAttribute("tint",new BufferAttribute(colors,3));
  const plane=new Points(geo,new ShaderMaterial({
    uniforms,blending:AdditiveBlending,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`${colorShader}
    uniform float uTime,uTurn,uPulse,uGiftTime,uRadius,uResolution,uSkyQuality,uAccent;
    uniform vec4 uGround,uMix;
    attribute vec3 source,tint;
    varying vec4 sparkle;
    void main(){
      float phase=position.x*6.283185;
      float blink=.5+.5*cos(phase*73.+uTime*(1.8+3.4*position.y));
      float glint=pow(blink,6.);
      float r=pow(position.y,.69)*2.84+.04;
      float theta=phase+.048*sin(uTime+18.*r)+.027*uTime;
      vec3 p=vec3(cos(theta)*r,(position.z-.5)*.026,sin(theta)*r);
      float edge=1.-smoothstep(.72,2.85,r);
      vec3 hue=mix(vec3(.13,.94,.68),vec3(1.,.68,.22),.48+.42*cos(4.*theta-1.6*uTurn));
      hue=mix(hue,vec3(1.,.069,.39),uMix.z);
      hue=mix(hue,mix(vec3(1.,.05,.10),vec3(1.,.70,.21),position.z),uMix.w);
      vec3 light=mix(hue,vec3(.55,.80,1.),smoothstep(.5,1.82,r)*.76);
      float strength=(.22+.48*glint+.16*position.z)*edge;
      float diameter=1.3+3.5*position.z;
      if (mod(float(gl_VertexID),4.)<.5) {
        // A virtual image below the snow, rippled and softened with depth.
        float a=uTurn;
        float x=source.x*cos(a)-source.z*sin(a);
        float z=source.x*sin(a)+source.z*cos(a);
        float h=clamp((source.y+2.61)/5.86,0.,1.);
        p=vec3(x*.45+.016*sin(97.*h+2.6*uTime)+.035*(position.z-.5),
             -.26*h-.038*position.z,z*.41+.79*h);
        light=mix(tint,vec3(1.,.68,.23),.23);
        strength=(.22+.32*glint)*uMix.x*(1.-.86*h);
        diameter=3.6+7.6*position.y;
      } else {
        float wave=uMix.z*(1.-smoothstep(.0,.28,abs(r-.88-(uPulse-1.)*2.9)));
        float open=clamp(uGiftTime*.84,0.,1.);
        float shock=uMix.w*smoothstep(.0,.16,open)*(1.-smoothstep(.54,1.,open))*
          (1.-smoothstep(.0,.135,abs(r-2.76*open)));
        float thread=pow(.5+.5*cos(39.*r+.4*sin(6.*theta)-2.4*uTime),18.);
        p.y+=.07*shock+.019*sin(8.*p.x+4.*p.z+uTime)*edge;
        float bank=smoothstep(.36,1.04,r)*(1.-smoothstep(1.,2.84,r));
          float snow=uMix.x*bank;
          p.y+=.056*snow*(.83+.5*sin(4.*theta+4.*r));
          strength+=edge*(.24*thread+.32*wave)+1.95*shock+snow*(.23+.67*glint);
          light=mix(light,vec3(.56,.78,1.),snow*.66);
          diameter+=snow*2.2;
        light=mix(light,vec3(1.,.87,.48),shock);
        diameter+=4.*shock+1.85*wave;
        // Larger dim points make pools of light underneath the sharp crystals.
        if(position.z>.916){
          diameter=32.+46.*position.x;
          strength*=.052;
        }
      }
      vec4 eye=modelViewMatrix*vec4(p*uRadius,1.);
      gl_Position=projectionMatrix*eye;
      float d=clamp(15./-eye.z,.5,2.1);
      gl_PointSize=max(1.2,diameter*uResolution*min(uRadius*.56,1.28)*d);
      sparkle=vec4(palette(light),strength*uGround.z*(1.+.23*uAccent)*(1.52-.52*uSkyQuality));
    }`,
    fragmentShader:`
    varying vec4 sparkle;
    void main(){
      vec2 d=gl_PointCoord-.5;
      d.y*=1.38;
      gl_FragColor=vec4(sparkle.rgb,sparkle.a*max(0.,1.-4.*dot(d,d))*exp(-11.*dot(d,d)));
    }`
  }));
  plane.renderOrder=-2;
  plane.frustumCulled=false;
  scene.add(plane);
  const center=new Vector3();
  return (camera,group,fade)=>{
    const {x:tree,z:heart,w:gift}=uniforms.uMix.value;
    const scale=uniforms.uScale.value,love=uniforms.uHeartScale.value;
    const total=tree+heart+gift;
    const opacity=total*fade;
    plane.visible=opacity>.012;
    if (!plane.visible) { ground.value.z=0; return; }
    const factor=group.scale.x/total;
    radius.value=Math.max(.48,factor*(tree*scale.x*2.22+heart*love.x*2.35+gift*scale.z*2.48));
    plane.position.copy(group.position);
    plane.position.y-=factor*(tree*scale.x*2.66+heart*love.y*2.83+gift*scale.z*2.61);
    center.copy(plane.position).project(camera);
    ground.value.set(center.x,center.y,opacity,radius.value/3.6);
    geo.setDrawRange(0,Math.round(count*uniforms.uSkyQuality.value));
  };
}
