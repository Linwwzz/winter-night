import {AdditiveBlending,BufferGeometry,DynamicDrawUsage,InterleavedBuffer,InterleavedBufferAttribute,Points,ShaderMaterial} from "three";

// All three activities reuse one position, size and colour buffer.
export function makeLights(scene,uniforms) {
  const geometry=new BufferGeometry();
  const buffer=new InterleavedBuffer(new Float32Array(12600*8),8).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position",new InterleavedBufferAttribute(buffer,3,0));
  geometry.setAttribute("aSize",new InterleavedBufferAttribute(buffer,1,3));
  geometry.setAttribute("aPaint",new InterleavedBufferAttribute(buffer,4,4));
  const stars=new Points(geometry,new ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,transparent:true,blending:AdditiveBlending,
    vertexShader:`
      uniform vec2 uSnowPixel;
      uniform float uResolution;
      attribute float aSize;
      attribute vec4 aPaint;
      varying vec4 vTint;
      varying float vRay;
      void main(){
        vec2 p=(position.xy*uSnowPixel-1.)*vec2(1.,-1.);
        gl_Position=vec4(p,clamp(-position.z*.1,-.9,.9),1.);
        gl_PointSize=max(1.,abs(aSize)*uResolution);
        vTint=aPaint;
        vRay=step(aSize,0.);
      }`,
    fragmentShader:`
      varying vec4 vTint;
      varying float vRay;
      void main(){
        vec2 p=abs(gl_PointCoord-.5);
        float r=dot(p,p);
        float glow=exp(-25.*r)+.17*exp(-7.*r);
        if(vRay>.5) glow=exp(-126.*r)+.22*glow+1.4*exp(-94.*min(p.x,p.y))*max(0.,1.-4.*r);
        gl_FragColor=vec4(vTint.rgb,glow*vTint.a*max(0.,1.-4.*r));
      }`
  }));
  stars.frustumCulled=false;
  stars.visible=false;
  stars.renderOrder=4;
  scene.add(stars);
  let n=0;
  const data=buffer.array;
  function dot(x,y,z,size,color,alpha=1) {
    if (n>=data.length || alpha<=.002) return;
    data[n++]=x;data[n++]=y;data[n++]=z;data[n++]=size;
    data[n++]=color[0];data[n++]=color[1];data[n++]=color[2];data[n++]=alpha;
  }
  function commit() {
    stars.visible=!!n;
    if (!n) return;
    geometry.setDrawRange(0,n/8);
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0,n);
    buffer.needsUpdate=true;
    n=0;
  }
  return {dot,commit};
}
