import {BufferAttribute,BufferGeometry,Points,ShaderMaterial,Vector2,Vector4} from "three";

// Reuse a single coloured point cloud. Only a small copy of the current
// picture is read, never a screen capture or a frame from the webcam.
export function addLightPhoto(scene,container,{uResolution},motion) {
  const album=document.getElementById("album");
  const sample=document.createElement("canvas");
  const ctx=sample.getContext("2d",{willReadFrequently:true});
  const max=15360;
  const points=new BufferGeometry();
  const coordinates=new BufferAttribute(new Float32Array(max*3),3);
  const colors=new BufferAttribute(new Uint8Array(max*4),4,true);
  points.setAttribute("position",coordinates);
  points.setAttribute("ink",colors);
  const frame=new Vector4(),start=new Vector2();
  const uniforms={uResolution,frame:{value:frame},start:{value:start},
    progress:{value:0},spacing:{value:1},turn:{value:0},aspect:{value:1}};
  const cloud=new Points(points,new ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`
      attribute vec4 ink;
      uniform float progress,spacing,uResolution,turn,aspect;
      uniform vec2 start;
      uniform vec4 frame;
      varying vec4 shade;
      varying float spark;
      void main() {
        float seed=position.z, t=progress;
        float flight=smoothstep(.0,.54,t);
        float settle=smoothstep(.22,.80,t-.16*seed);
        float haze=sin(3.14159*min(1.,t*1.18));
        float angle=seed*182.49+3.22*t+position.y*1.3;
        float depth=sin(angle*2.7)*haze;
        vec2 dest=frame.xy+position.xy*frame.zw;
        vec2 center=mix(start,frame.xy,flight);
        vec2 wind=vec2(cos(angle)/aspect,sin(angle))*(.08+.71*seed)*min(1.,aspect);
        center.y+=.15*sin(3.14159*flight);
        if (turn!=0.) {
          center=frame.xy;
          wind.x+=turn*(.16+.27*seed)*min(1.,1./aspect);
        }
        vec2 p=mix(center+(.05+.65*flight)*position.xy*frame.zw+wind*haze,dest,settle);
        float perspective=1./(1.-.39*depth*(1.-settle));
        p=center+(p-center)*perspective;
        gl_Position=vec4(p,-.5,1.);
        spark=step(.945,seed)*(1.-settle);
        vec3 color=mix(ink.rgb,vec3(1.,.71,.31),.47*(1.-settle));
        color+=vec3(.48,.31,.17)*spark;
        float fade=smoothstep(.0,.12,t)*(1.-smoothstep(.79,1.,t));
        shade=vec4(color,ink.a*fade*(.72+.28*settle));
        gl_PointSize=max(1.,uResolution*perspective*(mix(1.38+3.1*seed,spacing,settle)+6.*spark));
      }`,
    fragmentShader:`
      varying vec4 shade;
      varying float spark;
      void main() {
        vec2 d=abs(gl_PointCoord-.5);
        float r=dot(d,d);
        float alpha=1.-smoothstep(.053,.247,r);
        float flare=exp(-39.*min(d.x,d.y))*max(0.,1.-4.*r);
        gl_FragColor=vec4(shade.rgb,shade.a*mix(alpha,.62*alpha+.68*flare,spark));
      }`
  }));
  cloud.renderOrder=6;
  cloud.frustumCulled=false;
  cloud.visible=false;
  scene.add(cloud);
  let elapsed,duration,back,anchor;
  function clear(){
    cloud.visible=false;
    album.removeAttribute("data-grains");
    album.style.removeProperty("--clarity");
    anchor=null;
  }
  function origin(rect,bounds) {
    start.set((rect.x+rect.width/2-bounds.x)/bounds.width*2-1,
              1-(rect.y+rect.height/2-bounds.y)/bounds.height*2);
  }
  function play(image,rect,orb,closing=false,direction=0){
    clear();
    if (motion.matches || !ctx || !image?.naturalWidth || !rect.width || !rect.height) return;
    const bounds=container.getBoundingClientRect();
    const ratio=Math.min(2.8,Math.max(.35,rect.width/rect.height));
    const w=sample.width=Math.floor(Math.sqrt(max*ratio));
    const h=sample.height=Math.floor(max/w);
    let bytes;
    try {
      ctx.drawImage(image,0,0,w,h);
      bytes=ctx.getImageData(0,0,w,h).data;
    } catch { return; }
    colors.array.set(bytes);
    for(let i=0;i<w*h;i++) coordinates.setXYZ(i,
      (i%w+.5)*2/w-1,1-(Math.floor(i/w)+.5)*2/h,(.37+i*.754877666)%1);
    colors.needsUpdate=coordinates.needsUpdate=true;
    points.setDrawRange(0,w*h);
    frame.set((rect.x+rect.width*.5-bounds.x)*2/bounds.width-1,
      1-(rect.y+rect.height*.5-bounds.y)*2/bounds.height,rect.width/bounds.width,rect.height/bounds.height);
    uniforms.spacing.value=Math.max(2.2,1.72*rect.width/w);
    uniforms.aspect.value=bounds.width/bounds.height;
    uniforms.turn.value=direction;
    anchor=closing ? orb : null;
    origin(typeof orb==="function" ? orb() : orb,bounds);
    back=closing;
    elapsed=0;
    duration=direction ? .36 : closing ? .43 : .55;
    album.setAttribute("data-grains","");
    cloud.visible=true;
    update(0);
  }
  function update(dt){
    if (!cloud.visible) return;
    elapsed+=dt;
    if (elapsed>=duration || album.hidden) { clear(); return; }
    if (anchor) origin(anchor(),container.getBoundingClientRect());
    const t=uniforms.progress.value=back ? 1-elapsed/duration : elapsed/duration;
    const sharp=Math.min(1,Math.max(0,(t-.56)/.39));
    const ball=uniforms.turn.value ? 0 : Math.max(0,1-t*4.7);
    const alpha=.035+.965*Math.max(ball,sharp*sharp*(3-2*sharp));
    album.style.setProperty("--clarity",alpha.toFixed(3));
  }
  return {update,play,clear};
}
