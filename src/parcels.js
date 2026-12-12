import {
  BoxGeometry, CatmullRomCurve3, Color, InstancedMesh, Object3D,
 ShaderMaterial, TubeGeometry, Vector3
} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

function giftGeometry() {
  const pieces=[
    new BoxGeometry(1,.78,1).translate(0,.39,0),
    new BoxGeometry(1.065,.16,1.065).translate(0,.85,0)
  ];
  for (const side of [-1,1]) {
    const loop=[[0,.96,0],[.16,1.13,.04],[.32,1.12,.07],[.27,.99,.04],[0,.96,0]];
    const path=new CatmullRomCurve3(loop.map(([x,y,z])=>new Vector3(x*side,y,z*side)));
    pieces.push(new TubeGeometry(path,16,.024,5));
  }
  return mergeGeometries(pieces);
}

export function addParcels(scene) {
  const colors=[0xf32236,0x11a273,0xeec87c,0xbae5fc,0xea1837,0xffce86,0x08925e,0xec143c];
  const sizes=[.30,.22,.19,.23,.24,.18,.24,.22];
  const boxes=new InstancedMesh(giftGeometry(),new ShaderMaterial({
    vertexShader:`
      varying vec3 local, normalEye, wrapping;
      void main(){
        local=position;
        normalEye=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        wrapping=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local, normalEye, wrapping;
      void main(){
        vec3 n=normalize(normalEye);
        float ribbon=1.-smoothstep(.047,.068,min(abs(local.x),abs(local.z)));
        vec3 silk=wrapping.g>.82 && wrapping.r>.65 ? vec3(1.,.29,.45) : vec3(1.,.97,.86);
        vec3 color=mix(wrapping,silk,max(ribbon,step(.931,local.y)));
        float light=.59+.43*max(0.,dot(n,vec3(-.54,.68,.5)))+.16*max(n.y,0.);
        light*=.76+.24*smoothstep(.0,.12,abs(local.y-.77));
        float edge=max(abs(local.x),abs(local.z));
        color=color*light+.09*smoothstep(.51,.535,edge)+.06*pow(1.-abs(n.z),3.);
        gl_FragColor=vec4(color,1.);
      }`
  }),colors.length);
  colors.forEach((value,i)=>boxes.setColorAt(i,new Color().setHex(value).convertLinearToSRGB()));
  boxes.frustumCulled=false;
  scene.add(boxes);
  const pose=new Object3D();
  return (time,turn,mix,scale,bloom)=>{
    boxes.visible=mix.x+mix.w>.02;
    if(!boxes.visible) return;
    for(let i=0;i<sizes.length;i++) {
      const a=i*2.4+turn;
      const h=.075+i*.083;
      const r=(1-h)*1.87+.18;
      const b=i*Math.PI/4+.37+.055*Math.sin(time*.82);
      pose.position.set(
        r*Math.cos(a)*scale.x*mix.x+1.91*Math.cos(b)*scale.z*mix.w,
        (4.87*h-2.30)*scale.x*mix.x+(1.91*Math.sin(b)-.11)*scale.z*mix.w,
        r*Math.sin(a)*scale.x*mix.x+.75*scale.z*mix.w
      );
      pose.rotation.set(.13,.4-i*1.7-turn,.21*Math.sin(a+time));
      pose.scale.setScalar(sizes[i]*(scale.x*mix.x+scale.z*mix.w)*(1-bloom));
      pose.updateMatrix();
      boxes.setMatrixAt(i,pose.matrix);
    }
    boxes.instanceMatrix.needsUpdate=true;
  };
}
