import {AdditiveBlending, BufferGeometry, DynamicDrawUsage, InterleavedBuffer,
  InterleavedBufferAttribute, Points, ShaderMaterial, Vector2, Vector3} from "three";

import {colorShader} from "./palette.js";
import {effect} from "./fx.js";

const waveDelay=.80, launchGap=.10, airTime=1.25, fireworkTime=.86;
export const unboxDuration=.34+3*waveDelay+3*launchGap+airTime+fireworkTime+.05;

export function createSleigh(scene,group,camera,{uGiftTime,uScale,uMix,uAccent,uHues,uTint}) {
  // All moving parts and falling presents share one point draw behind the main particles.
  const geometry=new BufferGeometry();
  // Up to three waves overlap while the sleigh is also dropping gifts.
  const buffer=new InterleavedBuffer(new Float32Array(32768*7),7).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position",new InterleavedBufferAttribute(buffer,3,0));
  geometry.setAttribute("tint",new InterleavedBufferAttribute(buffer,4,3));
  const uniforms={viewport:{value:new Vector2()},unit:{value:1},flightTime:{value:0},uAccent,uHues,uTint};
  const lights=new Points(geometry,new ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`${colorShader}
      uniform vec2 viewport;
      uniform float unit,flightTime,uAccent;
      attribute vec4 tint;
      varying vec4 color;
      varying float flare;
      void main() {
        float id=float(gl_VertexID);
        float wave=sin(id*7.665+flightTime*(2.5+mod(id,5.)));
        flare=pow(.5+.5*wave,12.)*step(.89,fract(id*.618));
        // Negative sizes mark fireworks. Brighten their glints without adding gold.
        vec3 shine=position.z<0. ? tint.rgb*1.46 : vec3(1.,.94,.7);
        color=vec4(mix(tint.rgb,shine,flare*.46),tint.a*(.86+.24*wave));
        if(position.z<0.) color.a*=1.+.46*uAccent;
        color.rgb=palette(color.rgb);
        gl_Position=vec4((position.xy/viewport*2.-1.)*vec2(1.,-1.),.999,1.);
        gl_PointSize=max(1.7,unit*abs(position.z)*(1.+1.4*flare));
      }`,
    fragmentShader:`
      varying vec4 color;
      varying float flare;
      void main() {
        vec2 p=abs(gl_PointCoord-.5);
        float r=dot(p,p);
        float point=1.-smoothstep(.002,.043,r)+.32*exp(-15.*r);
        float star=exp(-55.*min(p.x,p.y))*max(0.,1.-4.*r);
        gl_FragColor=vec4(color.rgb,color.a*(point+star*flare));
      }`
  }));
  lights.frustumCulled=false;
  lights.renderOrder=-1;
  scene.add(lights);

  const canvas=document.createElement("canvas");
  canvas.width=144;canvas.height=128;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.lineCap=ctx.lineJoin="round";
  let cursor=0;
  // Read the native canvas matrix once per moving part, not once per spark.
  function transform() {
    const {a,b,c,d,e,f}=ctx.getTransform();
    return {a,b,c,d,e,f};
  }
  function dot(m,x,y,size,r,g,b,alpha=1) {
    const data=buffer.array;
    if(cursor>=data.length) return;
    data[cursor++]=m.a*x+m.c*y+m.e;
    data[cursor++]=m.b*x+m.d*y+m.f;
    data[cursor++]=size;
    data[cursor++]=r;
    data[cursor++]=g;
    data[cursor++]=b;
    data[cursor++]=alpha;
  }
  // Sample each articulated part only once. Its individual stars stay attached as it moves.
  function cloud(paint) {
    ctx.clearRect(0,0,144,128);
    ctx.save();
    ctx.translate(72,64);
    paint();
    ctx.restore();
    const pixels=ctx.getImageData(0,0,144,128).data;
    const points=[];
    for(let y=0;y<128;y+=1.82) for(let x=0;x<144;x+=1.82) {
      const u=x+.78*(Math.sin(y*12.3+x*8.7)*456.7%1);
      const v=y+.78*(Math.cos(x*42.7+y*5.4)*673.1%1);
      const i=4*(Math.floor(v)*144+Math.floor(u));
      if (pixels[i+3]>92) points.push(u-72,v-64,4.4+Math.sin(x+y),
        pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255);
    }
    return ()=>{
      const m=transform();
      for(let i=0;i<points.length;i+=6)
        dot(m,points[i],points[i+1],points[i+2],points[i+3],points[i+4],points[i+5]);
    };
  }
  const gold="#ffce62", snow="#fff9de", red="#ff253e";
  function path(d,fill,line,width=1.5) {
    const p=new Path2D(d);
    if (fill) { ctx.fillStyle=fill;ctx.fill(p); }
    if (line) { ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke(p); }
  }
  function oval(x,y,w,h,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,0,0,2*Math.PI);
    ctx.fill();
  }
  const thigh=cloud(()=>path("M-3 0Q-4 6 0 13L3 12 4 0Z","#e69345"));
  const hoof=cloud(()=>{
    path("M0 0L1 11",null,"#f6ac54",3);
    path("M1 10l3 3",null,"#fff2bc",4);
  });
  const body=cloud(()=>{
    path("M-16 0Q-30-4-25-11L-12-6Z",snow);
    path("M-20-2C-17-19 8-3 13-13L21-25 28-20 20 1C17 15-23 13-20-2Z","#cb7032","#ffbd61");
    path("M-9 7Q15 9 23-16L26-16Q23 17-9 7",snow);
    path("M14-10l10 5",null,red,5);
    oval(21,-4,2.6,2.6,gold);
    path("M22-25Q10-32 12-44M15-36l-9-3M17-31l2-9M26-25Q24-34 28-41M25-34l-4-5",null,"#ffd581",2.5);
    path("M21-27Q11-34 10-27L19-21Q18-15 33-16L38-21 29-24Q27-30 21-27Z","#d78642","#ffcb7a");
    oval(32,-18,6,3,snow);
    oval(26,-23,1.5,1.8,"#170f13");
    oval(37,-21,3.6,3.4,red);
  });
  function deer(x,y,phase) {
    ctx.save();
    ctx.translate(x,y+3*Math.sin(phase));
    ctx.rotate(-.12+.065*Math.cos(phase));
    for (const side of [-1,1]) for (const end of [-1,1]) {
      ctx.save();
      ctx.translate(13*end,3);
      const stride=Math.sin(phase+side*.91);
      ctx.rotate(-end*(.76+.62*stride));
      thigh();
      ctx.translate(1,11);
      ctx.rotate(.8-.46*stride);
      hoof();
      ctx.restore();
    }
    body();
    dot(transform(),37,-21,12,1,.025,.06);
    ctx.restore();
  }
  const arm=cloud(()=>{
    path("M0 0L-14-2",null,red,10);
    path("M-14-6l-2 8",null,snow,5);
    oval(-20,-4,5,5,"#1bdf93");
  });
  const santa=cloud(()=>{
    path("M-57 26H30Q52 26 48 13Q45 8 40 13M-37 15l4 11M19 14l-4 12",null,gold,3.3);
    path("M-50 3Q-65-22-39-27L-46-37-30-34-33-27Q-11-27-8 5Z","#148865","#73dfa9");
    path("M-43-27l13-2",null,gold,3);
    oval(-5,-3,19,21,"#e81336");
    oval(-2,-24,14,15,snow);
    oval(2,-26,10,9,"#ffbb8a");
    path("M-17-30Q-22-43-33-34Q-19-55 6-37L11-31Z",red,"#ff7373");
    oval(-32,-34,5,5,snow);
    path("M-16-31Q-6-36 10-31",null,snow,6);
    oval(6,-27,1.65,1.9,"#320e1a");
    oval(12,-23,3,2.8,"#ff6860");
    path("M-11-25Q-5-18 12-20Q17-9 4-4Q-13-5-11-25Z",snow);
    path("M8-8L22-4",null,red,10);
    oval(23,-4,5,5,"#167363");
    path("M-60-11C-48 2 9 10 34-5L27 16Q-9 28-45 14Z","#cf0934",gold,2.5);
    path("M-47 5Q-12 21 29 8",null,"#ff6e42",3);
    path("M-13 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z",snow);
  });
  const paper=[
    [1,.78,.025],[.52,.045,1],[.01,.81,1],[1,.018,.05],
    [.04,.96,.29],[1,.035,.52],[.045,.24,1],[1,.28,.015]
  ];
  const fallTime=1.22, burstTime=.86;
  function parcel(age,i,[red,green,blue],detail=0) {
    ctx.rotate((i%2 ? -1 : 1)*(detail ? .26+age*1.7 : age*3));
    const m=transform();
    const step=detail ? 1 : 2, tilt=detail ? .31+.13*Math.sin(i+age*4) : .23;
    for(let face=0;face<4;face++) {
      const angle=face*Math.PI/2+age*2.7+i, c=Math.cos(angle),s=Math.sin(angle);
      if(c<=0) continue;
      for(let u=-10;u<=10;u+=step) for(let v=-8;v<=8;v+=step) {
        const r=detail && v<=-5 ? 10.8 : 10;
        const x=u*c+r*s, y=v+(r*c-u*s)*tilt;
        const ribbon=u===0 || v===0 || (detail ? v===-5 : v===-4);
        const size=detail ? detail*(ribbon ? 3.25 : 2.4+.42*Math.sin(13*u+4*v)) : ribbon ? 5.8 : 4.7;
        dot(m,x,y,size,ribbon ? 1 : red,ribbon ? .78 : green,ribbon ? .22 : blue,.25+.75*c);
      }
    }
    if(detail) {
      const a=age*2.7+i,c=Math.cos(a),s=Math.sin(a);
      for(let u=-10;u<=10;u++) for(let v=-10;v<=10;v++) {
        const silk=u===0 || v===0;
        dot(m,u*c+v*s,-8+(v*c-u*s)*tilt,detail*2.1,silk ? 1 : red,silk ? .78 : green,silk ? .22 : blue,.54);
      }
    }
    for(let a=0;a<6.25;a+=detail ? .10 : .25) {
      dot(m,7*Math.sin(a),-9-4*Math.sin(2*a),detail ? detail*3.3 : 4,1,.88,.52);
    }
  }
  const bursts=[];
  let keepsakes=[];
  let sparkCount=56,flightStart=0,surprise=false;
  function firework(m,t,i,radius,[red,green,blue]) {
    if(t<.075) effect("burst");
    const flash=Math.max(0,1-5*t);
    if (flash>0) {
      dot(m,0,0,-116,red,green,blue,.75*flash);
      dot(m,0,0,-42,red,green,blue,flash);
    }
    // Project a spherical burst, sampling older positions for each falling spark's tail.
    for (let j=0;j<sparkCount;j++) {
      const angle=j*2.39996+i*1.73, z=2*(j+.5)/sparkCount-1;
      const spread=radius*Math.sqrt(1-z*z)*(.88+.14*Math.sin(j*17+i));
      const shape=i%5;
      let vx=Math.cos(angle)*spread,vy=Math.sin(angle)*spread;
      if(shape===1) { vx=Math.cos(angle)*radius;vy=Math.sin(angle)*radius*.79+.2*vx; }
      if(shape===2) {
        vx=radius*Math.sin(angle)**3;
        vy=radius*(-13*Math.cos(angle)+5*Math.cos(2*angle)+2*Math.cos(3*angle)+Math.cos(4*angle))/16;
      }
      if(shape===3) {vx*=.82;vy=-Math.abs(vy)-radius*.16;}
      if(shape===4) {vx*=.48;vy-=radius*.46;}
      const fade=Math.min(1,(1-t)*2.4)*(.83+.17*Math.cos(42*t+j));
      // Split a few jets once, with gravity and a longer fade for the embers.
      if (shape!==1 && shape!==2 && j%6===0 && t>.37) {
        const age=(t-.37)/.63, dist=radius*.33*age*(1.57-.57*age);
        const ox=.76*vx,oy=.76*vy+.09*radius;
        for (let n=0;n<11;n++) {
          const b=n*2.39996+angle;
          const dx=dist*Math.cos(b),dy=dist*Math.sin(b)+radius*age*age*.42;
          dot(m,ox+dx,oy+dy,-(5+8*(1-age)),red,green,blue,(1-age)*1.27);
          dot(m,ox+dx*.86,oy+dy*.87,-5,red,green,blue,(1-age)*.79);
        }
      }
      const tails=sparkCount<50 ? 9 : 16;
      for (let k=0;k<tails;k++) {
        const u=t-.018*k;
        if (u<0) break;
        const travel=1-.92*(1-u)**3;
        const x=vx*travel-radius*.055*u;
        const y=vy*travel+radius*(.1*u+(shape>=3 ? 1.1 : .36)*u*u);
        const size=(k===0 ? 14 : 7.5)*(1+.25*z);
        dot(m,x,y,-size,red,green,blue,fade*(1-k/tails));
      }
    }
  }
  const wraps=[3,4,7,6,1,0,2,5,2,3,5,4,0,6,7,1].map(i=>paper[i]);
  const landings=wraps.map(()=>new Vector3());
  function unbox(width,height,s) {
    const elapsed=uGiftTime.value, weight=uMix.value.w;
    if(elapsed<=.34 || weight<.02) return;
    group.updateMatrix();
    const unit=uScale.value.z*group.scale.x*height/7.2;
    for(let i=0;i<wraps.length;i++) {
      const wave=Math.floor(i/4), slot=i%4;
      const age=elapsed-.34-wave*waveDelay-slot*launchGap;
      if(age<=0 || age>=airTime+fireworkTime) continue;
      const t=Math.min(1,age/airTime), side=i%2 ? 1 : -1;
      const outer=(slot<2)!==(wave%2===1);
      const point=landings[i];
      // Keep the burst at the projected landing point while the lid closes.
      if(t<1 || !point.landed) {
        const x=side*((outer ? .64 : .16)+((outer ? 2.65 : 1.34)+.26*Math.sin(i))*t);
        // Leave the lower right clear for the phone's camera preview.
        const drop=(wave%2 ? .02 : 1.2)-(width<=760 && side>0 ? .82 : 0);
        const y=.24+((outer ? 14 : 18)-(wave%2 ? 3 : 0))*t*(1-t)-drop*t*t;
        point.set(x,y,3.25*t+.45*Math.sin(2.4*i)).multiplyScalar(uScale.value.z).applyMatrix4(group.matrix);
        point.project(camera);
        point.x=Math.max(-.76,Math.min(.76,point.x));
        point.y=Math.max(-.47,point.y);
        point.landed=t===1;
      }
      const size=weight*Math.min(1,t*7);
      const px=unit*(.74+.13*t)*size/20;
      ctx.setTransform(1,0,0,1,width*(.5+point.x*.5),height*(.5-point.y*.5));
      if(t<1) {
        ctx.scale(px,px);
        parcel(t,i,wraps[i],px/s);
      } else {
        firework(transform(),(age-airTime)/fireworkTime,i,Math.min(width*(surprise ? .35 : .14),height*(surprise ? .32 : .124))*size,wraps[i]);
      }
    }
  }
  function draw(time,width,height,resolution,quality,film) {
    cursor=0;
    sparkCount=quality<.8 ? 36 : 56;
    const wide=width/height>1.1, duration=wide ? 16 : 13;
    const movie=film<13;
    const clock=movie ? film : time-flightStart+duration*.16, t=clock%duration;
    const s=movie ? Math.min(1.98,width/525,height/392) : Math.min(1.06,Math.max(.47,width/1530),height/620);
    const speed=movie ? (.50*width+251*s)/2.25 : (width+490*s)/duration;
    const x=movie ? (t-1.68)*speed-230*s : t*speed-207*s;
    const altitude=u=>{
      if (movie) return height*(.31+.076*Math.cos((u-1.68)*1.94)-.022*(u-3.7));
      const phase=u*7/duration;
      const base=height*((wide ? .186 : .233)+(wide ? .056 : .029)*Math.sin(phase+.5)+.016*Math.cos(phase*2));
      // Lift the team over the bow and the photo orbs on desktop.
      const center=((u*speed-136*s)/width-.5)*5;
      return wide ? base+(Math.max(height*.085,71*s)-base)*Math.exp(-center*center) : base;
    };
    const y=altitude(t);
    uniforms.viewport.value.set(width,height);
    uniforms.unit.value=s*resolution;
    uniforms.flightTime.value=time;
    const flip=movie ? 0 : Math.floor(clock/duration)%2;
    ctx.setTransform(flip ? -1 : 1,0,0,1,flip ? width : 0,0);
    const sky=transform();
    if (!movie || t>1.5 && t<8.8) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(altitude(t+.1)-y,.1*speed)*.55);
    ctx.scale(s,s);
    const harness=transform();
    for(let i=0;i<78;i++) {
      const a=i/77;
      dot(harness,24+152*a,-6-12*a+6*Math.sin(a*Math.PI*2),3.5,1,.78,.26);
    }
    deer(83,-6,t*6.4);
    deer(159,-13,t*6.4+.9);
    santa();
    ctx.translate(-14,-9);
    ctx.rotate(.48+.63*Math.sin(t*4.4));
    arm();
    ctx.restore();
    // Trace the preceding part of the flight rather than a fixed tail.
    for(let i=0;i<240;i++) {
      const a=i/240, u=t-1.75*a;
      const px=x-49*s-speed*(t-u),py=altitude(u)+s*(19+Math.sin(i*22+t*3)*(3+22*a));
      dot(sky,px,py,i%13 ? 4 : 9,1,.70+.26*Math.cos(i),.23,1-a);
    }
    }
    if (movie && t>=3.93 && t<6.76) {
      // A single tumbling gift follows a parabolic arc from the runner to the foot of the tree.
      const age=t-3.93;
      const u=Math.min(1,age/1.65);
      const launch=altitude(3.93)+17*s;
      const ground=height*(.5+2.43*uScale.value.x/7.2);
      const stride=.082*width;
      const px=width*.5+stride*u*(1.-u);
      const py=launch+(ground-launch)*u*u;
      ctx.save();
      ctx.translate(px,py);
      if (u<1) {
        const zoom=(1+2.25*u)*s;
        ctx.scale(zoom,zoom);
        parcel(u,0,paper[0],zoom/s);
      } else firework(transform(),(age-1.65)/1.18,0,Math.min(.47*width,.41*height),paper[0]);
      ctx.restore();
    }
    // Keep the last gift alive across a turn, in its original direction of flight.
    if (!movie) for (let pass=0;pass<=(t<fallTime+burstTime ? 1 : 0);pass++) {
      const elapsed=t+pass*duration;
      if (pass) ctx.setTransform(flip ? 1 : -1,0,0,1,flip ? 0 : width,0);
      for (let i=Math.floor(Math.min(duration,elapsed)*4.4/(2*Math.PI));i>=1;i--) {
        const start=i*2*Math.PI/4.4+.36, age=elapsed-start;
        if (age>=fallTime+burstTime) break;
        if (age<0 || start>=duration) continue;
        const fall=Math.min(age,fallTime),color=paper[i%paper.length];
        ctx.save();
        // In portrait, burst in the open sky above the model instead of inside it.
        const drop=height*(wide ? .095 : .069)*fall*fall;
        ctx.translate(start*speed-207*s-s*(28+54*fall),altitude(start)-s*(24+42*fall)+drop);
        if (age<fallTime) {
          const size=s*(wide ? 1.28 : 1.53);
          ctx.scale(size,size);
          parcel(age,i,color);
        } else {
          firework(transform(),(age-fallTime)/burstTime,i,Math.min(width*.18,height*.15,170),color);
        }
        ctx.restore();
      }
    }
    unbox(width,height,s);
    for (const box of keepsakes) {
      if (!box.visible) continue;
      const scale=box.size/28;
      ctx.setTransform(scale,0,0,scale,box.x,box.y);
      const phase=time*.34+box.color*.9;
      ctx.rotate((box.color%2 ? 1 : -1)*(.26+phase*1.7)+.13*Math.sin(time*1.95+box.color));
      parcel(phase,box.color,paper[box.color],scale/s);
    }
    for (let i=bursts.length-1;i>=0;i--) {
      const {x,y,stamp,index}=bursts[i],age=(time-stamp)/1.22;
      if(age>=1) { bursts.splice(i,1); continue; }
      if(age<0) continue;
      ctx.setTransform(1,0,0,1,x*width,y*height);
      firework(transform(),age,index,.31*Math.min(width,height),paper[index]);
    }
    geometry.setDrawRange(0,cursor/7);
    buffer.addUpdateRange(0,cursor);
    buffer.needsUpdate=true;
  };
  return {
    draw,
    fly(time) { flightStart=time; },
    surprise(enabled) { surprise=enabled; },
    float(items) { keepsakes=items; },
    burst(x,y,stamp,index=Math.floor(Math.random()*paper.length)) {
      if (bursts.length>=3) bursts.shift();
      bursts.push({x,y,stamp,index});
    }
  };
}
