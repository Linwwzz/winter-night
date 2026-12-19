import {AdditiveBlending,BufferAttribute,BufferGeometry,Points,ShaderMaterial,Vector3,Vector4} from "three";

// Idle until a gesture starts. One draw combines the thread, hand-held
// heart, message orb, finger circle and directional gust.
export function addMagic(scene,uniforms,sleigh) {
  const geo=new BufferGeometry(),count=4500,seed=new Float32Array(count*3);
  for (let i=0;i<count;i++) seed.set([(i*.61803399)%1,(i*.75487766)%1,(i*.4790833)%1],i*3);
  geo.setAttribute("position",new BufferAttribute(seed,3));
  const hands=new Vector4(),target=hands.clone(),ring=new Vector3(),orb=new Vector4(),wind=new Vector3();
  const effects=new Vector4();
  const sparks=new Points(geo,new ShaderMaterial({
    uniforms:{...uniforms,hands:{value:hands},ring:{value:ring},orb:{value:orb},wind:{value:wind},effects:{value:effects}},
    transparent:true,blending:AdditiveBlending,depthWrite:false,depthTest:false,
    vertexShader:`
      uniform float uTime,uResolution,uStretch,uAccent;
      uniform vec4 hands,effects,orb;
      uniform vec3 ring,wind;
      varying vec4 color;
      varying float star;
      void main(){
        float i=float(gl_VertexID),s=position.x,k=position.y,j=position.z;
        float beat=.5+.5*cos(4.1*uTime+27.*j);
        float glint=pow(beat,8.);
        vec2 fit=min(1.,uStretch)/vec2(uStretch,1.);
        vec2 p=vec2(0.);
        vec3 hue=vec3(1.,.56+.34*glint,.12+.42*glint);
        float light=0.,px=0.;
        star=step(.971,s)*glint;
        if(i<900.) {
          float t=fract(.28*uTime+s);
          float wave=sin(3.14159*t);
          p=mix(hands.xy,hands.zw,t);
          float a=11.*t-uTime*4.9+.26*k+3.14159*step(.5,j);
          p+=fit*vec2(.022*cos(a)+.023*(s-.5),.05*sin(a)-.082+.056*(k-.5))*wave;
          light=effects.x*(.67+.96*glint);
          px=2.2+2.9*k+8.*star;
        } else if(i<2550.) {
          if(orb.w>.5) {
            // A spherical shell with gold meridians. The same centre is
            // used for the photo's starting circle.
            float z=2.*s-1.,a=6.283185*k+uTime*1.96;
            float r=sqrt(max(0.,1.-z*z));
            vec3 v=vec3(r*cos(a),z,r*sin(a));
            float arc=step(.71,j);
            v.xy=mix(v.xy,vec2(1.23*cos(a),.29*sin(a)+.39*cos(a)),arc);
            p=orb.xy+fit*v.xy*(.16+.012*sin(4.*uTime))*(1.+.086*v.z);
            light=orb.z*(.41+.62*glint+.21*v.z);
            px=2.2+3.3*k+star*18.;
            if(i==900.) {p=orb.xy;px=145.;light=.76;star=1.;}
          } else {
            float a=6.283185*s;
            float st=sin(a);
            vec2 love=vec2(16.*st*st*st,13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a)+2.6)/16.;
            float r=k>.62 ? .94+.06*cos(5.*a-uTime*2.6) : sqrt(k/.62);
            p=orb.xy+love*fit*r*.249*(1.+.11*sin(5.*uTime)+.17*(j-.5));
            hue=mix(vec3(1.,.023,.21),vec3(1.,.6,.72),j*j);
            px=2.+3.45*k+12.*star;
            light=orb.z*(.48+.89*glint);
          }
        } else if(i<3430.) {
          float t=effects.y;
          float a=6.283185*s+t*3.37;
          float r=(1.+.066*sin(6.*a-9.*t)+.47*t*t+.43*(j-.5)*t)*ring.z;
          p=ring.xy+vec2(cos(a)/uStretch,sin(a))*(r+.023*(k-.5));
          light=effects.z*(.86+1.3*glint);
          px=2.75+3.1*j+15.*star;
        } else {
          float t=effects.w*(1.37+.57*k)-.59*s;
          p=vec2((2.48*t-1.24)*wind.x,wind.y+(j-.5)*(.67+1.37*t)+.11*sin(4.*t+k*4.)+.14*cos(11.*s));
          light=wind.z*(.56+.61*glint);
          hue=mix(vec3(.19,.93,1.),hue,k);
          px=1.8+4.65*s+15.*star;
        }
        gl_Position=vec4(p,-.3,1.);
        gl_PointSize=max(1.,px*uResolution*clamp(.85+.14*uStretch,.80,1.37));
        color=vec4(hue,light*(1.+.32*uAccent));
        if(light<.002) {gl_PointSize=1.;gl_Position.x=3.;}
      }`,
    fragmentShader:`
      varying vec4 color;
      varying float star;
      void main(){
        vec2 d=abs(gl_PointCoord-.5);
        float r=dot(d,d);
        float flare=exp(-61.*min(d.x,d.y))*max(0.,1.-r*4.);
        gl_FragColor=vec4(color.rgb,color.a*(exp(-18.*r)+flare*star));
      }`
  }));
  sparks.frustumCulled=false;
  sparks.renderOrder=5;
  sparks.visible=false;
  scene.add(sparks);
  let last=-9,raised=-9,whirl=-9,storm=-9,hold=false,blessing=false,landing;
  const time=()=>uniforms.uTime.value;
  function update(dt,enabled){
    const t=time(),ease=1-Math.exp(-dt*15),visible=t-last<.23;
    hands.lerp(target,ease);
    effects.x+=(Number(visible)-effects.x)*ease;
    effects.y=Math.min(1,Math.max(0,t-whirl)/1.54);
    effects.z=Math.min(1,Math.sin(effects.y*Math.PI)*2);
    effects.w=Math.min(1,Math.max(0,t-storm)/1.13);
    wind.z=Math.sin(effects.w*Math.PI);
    if (blessing) {
      orb.set(0,.073+.013*Math.sin(t*3.3),1,1);
    } else if (t-raised<.63) {
      const u=(t-raised)/.63;
      orb.set(orb.x,orb.y+(landing-orb.y)*Math.min(1,dt/Math.max(.01,.48-(t-raised))),
        1-Math.pow(u,5),0);
    } else {
      const cup=hold && visible;
      orb.z+=(Number(cup)-orb.z)*ease;
      if (cup) {
        orb.x=.5*(hands.x+hands.z);
        orb.y=Math.min(.75,.5*(hands.y+hands.w)+.30*Math.min(1,uniforms.uStretch.value));
      }
      orb.w=0;
    }
    sparks.visible=(enabled || blessing) && effects.x+effects.z+wind.z+orb.z>.006;
  }
  return {
    update,
    pair(pair,action) {
      const t=time();
      target.set(pair.ax,pair.ay,pair.bx,pair.by);
      if (t-last>.35) hands.copy(target);
      last=t;
      hold=action==="hold";
      if (action==="toss") {
        raised=t;
        orb.x=pair.x;
        orb.y=Math.min(.64,pair.y+.23);
        landing=Math.min(.78,orb.y+.52);
        sleigh.burst(.5+.5*orb.x,.5-.5*landing,t+.51,5);
        sleigh.burst(.37+.5*orb.x,.61-.5*landing,t+.72,3);
      }
    },
    shade(x,y,aspect){
      if (orb.z<.01 || blessing) return 0;
      const d=Math.hypot((x-orb.x)*aspect,y-orb.y)/Math.min(1,aspect);
      return .98*orb.z*Math.max(0,Math.min(1,(.61-d)*4.6));
    },
    circle({x,y,r}){ ring.set(x,y,r);whirl=time(); },
    sweep(direction,y){ wind.set(direction,y,0);storm=time(); },
    orb(enabled){blessing=enabled;if(!enabled)orb.z=0;},
    reset(){last=raised=whirl=storm=-9;hold=blessing=false;orb.set(0,0,0,0);effects.set(0,0,0,0);}
  };
}
