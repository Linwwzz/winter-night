import {makeLights} from "./starlight.js";
import {targetLock} from "./motions.js";

const tau=2*Math.PI;
const ice=[.34,.75,1],white=[.9,1,1],lilac=[.65,.43,1],gold=[1,.53,.09],honey=[1,.87,.53];
const clamp=(x,l=0,r=1)=>Math.max(l,Math.min(r,x));
const ease=t=>1-(1-clamp(t))**3;
const $=id=>document.getElementById(id);
const wishes=["愿温暖如约而至","愿你每天都有惊喜","愿星光照亮回家的路","愿我们常常见面","愿新的一年平安喜乐","愿美好与你相遇","愿心愿一一实现","愿这份快乐陪着你"];

export function bindActivities({particles,page,field,album,photos,choose,open,close,stop,guide,reduced}) {
  const bar=$("play-bar"),tip=$("play-tip"),objects=$("play-objects");
  const undo=$("play-undo"),done=$("play-done"),finger=$("finger");
  const buttons=[...document.querySelectorAll("[data-play]")];
  const scene=field.parentElement;
  let mode,previous,lights,uniforms,sleigh;
  let clock=0,yaw=0,speed=0,lean=0,targetLean=0,items=[],cursor,selected,grip;
  let w=innerWidth,h=innerHeight,unit=Math.min(w,h),center=h*.46,initialSpan,zoom=1,hoverUntil=0;
  const aim=targetLock();
  let progress=0,releaseAt,successUntil=0,lastHand=-Infinity,pointTime=-Infinity;
  let wind=0,phase,phaseAt,releaseQueued,crystals=[],strokes=[],drawing,lastInk,finishAt;
  const cameraOn=()=>page.hasAttribute("data-camera");
  const label=text=>{if (tip.textContent!==text) tip.textContent=text;};
  function menuState() {
    for (const btn of buttons) btn.setAttribute("aria-pressed",String(btn.dataset.play===mode));
    done.hidden=mode!=="ink" && mode!=="snow";
    undo.hidden=mode!=="ink";
    done.disabled=mode==="ink" && !strokes.length;
    undo.disabled=!strokes.length;
    done.textContent=mode==="ink" ? "点亮" : phase==="ball" ? "放烟花" : "聚成球";
    bar.hidden=!mode || mode==="finish";
  }
  function targetHint() {
    if(grip) return "捏合成功 · 松开两指查看";
    if(aim.locked) return mode==="orbit" ? "已锁定 · 捏合选中照片" : "已锁定 · 捏合拆开礼物";
    if(!finger.hidden) return "正在瞄准 · 指尖稍停";
    return mode==="orbit" ? "移掌旋转 · 食指选照片" : "食指指向一份礼物";
  }
  function instructions() {
    if (mode==="orbit") label(cameraOn() ? targetHint() : "左右拖动星空，轻点照片查看");
    if (mode==="parcels") label(cameraOn() ? targetHint() : "选一份礼物，拆开冬日回忆");
    if (mode==="ink") label(cameraOn() ? "伸食指写字，收起换笔" : "在夜空写下心愿");
    if (mode==="snow") label(phase==="ball" ? (cameraOn() ? "张开手掌，放烟花" : "轻点水晶球") :
      phase==="burst" ? "再接一捧雪吧" : (cameraOn() ? "掌心接雪，握拳聚成球" : "移动接雪，轻点聚拢"));
  }
  function exit(restore=true) {
    if (!mode) return;
    const back=previous;
    delete page.dataset.play;
    mode=undefined;
    close();
    objects.replaceChildren();
    objects.hidden=true;
    sleigh.float([]);
    lights.commit();
    uniforms.uWind.value=0;
    items=[];strokes=[];crystals=[];
    clearAim();
    cursor=drawing=pen=drag=initialSpan=undefined;
    album.style.removeProperty("--inspect");
    menuState();
    if (restore) choose(back);
  }
  function select(item) {
    if(selected===item) return;
    if(selected) delete selected.button.dataset.hot;
    selected=item;
    if(item) item.button.dataset.hot="";
  }
  function clearAim() {
    if(grip) delete grip.button.dataset.held;
    grip=releaseAt=undefined;
    progress=successUntil=hoverUntil=0;
    pointTime=lastHand=-Infinity;
    aim.reset();
    select(null);
    finger.hidden=true;
  }
  function addItems() {
    const gift=mode==="parcels";
    const order=photos().map((_,i)=>i);
    if(gift) {
      for(let i=order.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      order.length=Math.min(5,order.length);
    }
    objects.hidden=false;
    items=order.map((index,k)=>{
      const item=photos()[index],button=document.createElement("button");
      button.type="button";
      button.className=gift ? "floating-parcel" : "orbit-photo";
      button.setAttribute("aria-label",gift ? "拆开礼物 "+(k+1) : "打开星空照片 "+(index+1));
      if (!gift) {
        const img=new Image();
        img.draggable=false;
        img.alt="";
        img.src=item.thumb || item.preview?.data || item.src;
        button.append(img);
      }
      button.hidden=true;
      const body={index,button,color:[3,4,0,5,2][k%5],visible:false,x:0,y:0,z:0,size:1};
      button.onfocus=()=>select(body);
      button.onclick=e=>{if(!moved || !e.detail) reveal(body);};
      objects.append(button);
      return body;
    });
    if (gift) sleigh.float(items);
  }
  function enter(next) {
    if (!particles) return;
    stop();
    guide(false);
    if (!$("lesson").hidden) $("end-lesson").click();
    if (mode===next) {exit();return;}
    const back=previous && mode ? previous : page.dataset.mode;
    exit(false);
    close();
    if (!lights) particles.attachPlay((root,u,s)=>{
      lights=makeLights(root,u);
      uniforms=u;
      sleigh=s;
      return draw;
    });
    particles.aim(null,true);
    particles.orient(0,0);
    previous=back;
    if(next!=="parcels") choose("scatter");
    mode=page.dataset.play=next;
    phase="collect";phaseAt=0;
    clock=yaw=speed=targetLean=lean=wind=0;
    zoom=1;
    if(mode==="orbit" || mode==="parcels") addItems();
    if(mode==="snow") resetSnow();
    if(mode==="ink") lastInk=-Infinity;
    menuState();
    instructions();
  }
  function reveal(item) {
    if (!item || !item.visible || page.dataset.album==="open") return;
    const rect=item.button.getBoundingClientRect();
    if (mode==="parcels") {
      sleigh.burst(item.x/w,item.y/h,uniforms.uTime.value,item.color);
    }
    clearAim();
    initialSpan=undefined;zoom=1;
    open(item.index,1,rect);
    if(mode==="parcels") $("photo-title").textContent=photos()[item.index].wish || wishes[item.index%wishes.length];
  }
  function place(body,x,y,z,size,roll,tilt) {
    const {button}=body;
    body.x=x;body.y=y;body.z=z;body.size=size;
    body.visible=size>8 && page.dataset.album!=="open";
    button.hidden=!body.visible;
    if(!body.visible) return;
    const scale=size/100*(body===selected ? 1.11 : 1);
    button.style.zIndex=body===selected ? 45 : 3+Math.round((z+1)*20);
    button.style.opacity=body===selected ? 1 : clamp(.83+.26*z,.47,1);
    button.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) translate(-50%,-50%) perspective(700px) rotateY("+tilt.toFixed(1)+"deg) rotate("+roll.toFixed(1)+"deg) scale("+scale.toFixed(4)+")";
  }
  function orbit(dt,time) {
    const {dot}=lights;
    const vertical=h>w*1.12;
    const size=Math.min(122,unit*(items.length>12 ? .136 : .17),h*.165);
    const rx=Math.min((w-1.55*size)*.46,h*.55),ry=Math.min((h-1.48*size)*.39,w*.53);
    const count=items.length;
    const radius=ease(clock/880);
    const depth=.65+lean*.2,cos=Math.cos(depth),sin=Math.sin(depth);
    // Incline a rotating disc, then project its light and photos with one camera.
    const tilt=vertical ? 1.34+lean*.25 : -.24+lean*.25;
    const ca=Math.cos(tilt),sa=Math.sin(tilt);
    const X=vertical ? ry : rx,Y=vertical ? rx : ry;
    const cx=w*.5,cy=center;
    yaw+=dt*(speed+(reduced.matches || grip || cursor || selected ? 0 : .119));
    speed*=Math.exp(-dt*4.3);
    lean+=(targetLean-lean)*(1-Math.exp(-dt*4));
    const n=uniforms.uSkyQuality.value<.8 ? 1400 : 2750;
    for(let i=0;i<n;i++) {
      const seed=(i*.81917235)%1,r=.035+seed*1.18;
      const a=4.2*r+i%3*tau/3+yaw+time*.078+.95*Math.sin(i*17.483);
      const x=r*Math.cos(a),v=r*Math.sin(a),z=v*sin+.09*Math.sin(11.34*i);
      const y=v*cos+.11*Math.sin(i*3.43+time*.16)*(1-r*.58),p=radius/(1-.19*z);
      const px=cx+(X*x*ca-Y*y*sa)*p,py=cy+(X*x*sa+Y*y*ca)*p;
      const spark=.5+.5*Math.sin(i*5.23+time*(1+seed*2));
      dot(px,py,z,i%91 ? 1.5+3*spark : -17-9*spark,i%5===1 ? honey : i%7<4 ? ice : lilac,(.19+.64*spark)*radius);
    }
    dot(cx,cy,.3,unit*.38,lilac,.29*radius);
    dot(cx,cy,.4,-unit*(.14+.023*Math.sin(time*2.)),honey,radius);
    dot(cx,cy,.4,unit*.086,white,.85*radius);
    const rings=Math.ceil(count/12);
    for(let i=0;i<count;i++){
      const body=items[i], ring=i%rings;
      const total=Math.ceil((count-ring)/rings);
      const a=yaw+(Math.floor(i/rings)+ring*.39)*tau/total+.21;
      const r=.94-.44*ring/rings;
      const x=Math.cos(a)*r, v=Math.sin(a)*r,z=v*sin;
      const y=v*cos+.08*Math.sin(2*a+time*.34+ring);
      const p=radius/(1-.22*z);
      const px=cx+(X*x*ca-Y*y*sa)*p,py=cy+(X*x*sa+Y*y*ca)*p;
      place(body,px,py,z,size*p*(1+.17*z),Math.sin(a)*6,17*Math.cos(a));
      dot(px,py,z,body.size*1.88,body===selected ? honey : gold,.27);
    }
    if(count>1) for(let i=0;i<count;i++) {
      const from=items[i],to=items[(i+rings<count ? i+rings : i%rings)];
      const len=Math.hypot(from.x-to.x,from.y-to.y),n=Math.min(125,Math.ceil(len/2));
      for(let j=0;j<n;j++){
        const f=j/n,glint=Math.pow(.5+.5*Math.cos(f*5+i*2-time*2.8),19);
        dot(from.x+(to.x-from.x)*f,from.y+(to.y-from.y)*f,0,2.6+4*glint,honey,(.52+.46*glint)*radius);
      }
    }
  }
  function parcels(time) {
    const size=Math.min(unit*.151,h*.15,98);
    const cx=w*(w/h>1.1 ? .571 : .5),cy=h*.44;
    const rx=Math.min(w*.354,h*.46),ry=Math.min(w*.375,h*.263);
    const radial=items.length>2;
    items.forEach((item,i)=>{
      const a=tau*i/items.length-Math.PI*.5+(radial ? 0 : Math.PI*.5);
      const t=clamp((clock-1010-234*i)/860),r=ease(t);
      const x=Math.cos(a)*r*rx,y=Math.sin(a)*r*ry;
      const z=.45+.32*Math.sin(time*1.2+i);
      const cy2=items.length===1 ? center-h*.16 : cy;
      const px=clamp(cx+x+Math.sin(time+i)*size*.14,size*.68,w-size*.68);
      const py=clamp(cy2+y-ry*1.07*Math.sin(t*Math.PI)+size*.14*Math.sin(time*1.7+i),68+size/2,h-128-size/2);
      place(item,px,py,z,size*r*(.95+.11*z)*(item===selected ? 1.16 : 1),0,0);
      if(item.visible) {
        lights.dot(px,py,z,size*1.65,gold,.22);
        for(let j=0;j<28;j++){
          const b=time+j*tau/28,rad=size*(.66+.04*Math.sin(j));
          lights.dot(px+Math.cos(b)*rad,py+Math.sin(b)*rad,z,j%8 ? 2 : -9,honey,.52);
        }
      }
    });
  }

  function resetSnow() {
    crystals=Array.from({length:1250},(_,i)=>{
      const z=2*(i+.5)/1250-1,a=i*2.39996323;
      const r=Math.sqrt(1-z*z),s=i%5 ? 1 : Math.random();
      return {x:Math.random(),y:Math.random(),z,dx:0,dy:.09+Math.random()*.12,
        u:s*r*Math.cos(a),v:s*r*Math.sin(a),seed:Math.random()};
    });
    cursor={x:.5,y:.56};
  }
  function snowAction(action) {
    if(phase==="collect" && action!=="scatter") {
      phase="ball";phaseAt=clock;releaseQueued=false;
    } else if(phase==="ball" && action!=="tree") {
      if(clock-phaseAt<360) {releaseQueued=true;return;}
      phase="burst";phaseAt=clock;
      const x=cursor.x,y=cursor.y-.05;
      for(let i=0;i<crystals.length;i++){
        const c=crystals[i],a=i*2.39996,r=.31+.67*c.seed;
        c.dx=Math.cos(a)*r*unit/w;c.dy=(Math.sin(a)*r-.28)*unit/h;
      }
      sleigh.burst(x,y,uniforms.uTime.value,2);
      sleigh.burst(x*.68,y*.69,uniforms.uTime.value+.22,5);
      sleigh.burst(.33+x*.65,.15+y*.51,uniforms.uTime.value+.37,0);
    }
    instructions();menuState();
  }
  function collect(x,y) {
    if (!cursor) return;
    wind=clamp(wind+(x-cursor.x)*1.7,-1.3,1.3);
    cursor.x=clamp(x,.14,.86);
    cursor.y=clamp(y,.23,.8);
  }
  function snow(dt,time) {
  if (releaseQueued && phase==="ball" && clock-phaseAt>=360) snowAction();
    const count=uniforms.uSkyQuality.value<.73 ? 870 : crystals.length;
    const {dot}=lights;
    const x=cursor.x*w,y=cursor.y*h-.046*h;
    const t=(clock-phaseAt)/1000;
    const ball=phase==="ball",burst=phase==="burst";
    wind*=Math.exp(-dt*3.9);
    uniforms.uWind.value+=wind*dt*.92;
    const radius=Math.min(unit*.24,h*.214);
    const s=Math.sin(.67*time),c=Math.cos(.67*time);
    for (let i=0;i<count;i++){
      const p=crystals[i],seed=p.seed,z=p.z*c-p.u*s;
      const fog=1/(1-z*.21);
      const collected=i%3!==0 && clock>seed*1800;
      if (ball) {
        const gx=x+(p.u*c+p.z*s)*radius*fog,gy=y+p.v*radius*fog;
        const k=1-Math.exp(-dt*(6+7*seed));
        p.x+=(gx/w-p.x)*k;p.y+=(gy/h-p.y)*k;
      } else if (burst) {
        p.x+=p.dx*dt;p.y+=p.dy*dt;
        p.dy+=dt*.84*unit/h;
        p.dx*=Math.exp(-dt*1.35);
      } else {
        const tx=cursor.x+(p.u*c+p.z*s)*radius*.91/w;
        const ty=(y+radius*(.25+.09*p.v-.44*p.u*p.u+.054*Math.sin(time*3+i)))/h;
        if(collected && p.y>ty-.2) {
          const k=1-Math.exp(-dt*(3.7+seed*4));
          p.x+=(tx-p.x)*k;p.y+=(ty-p.y)*k;
        } else {
          const fall=.105+.23*seed;
          p.x+=(wind*.56+.018*Math.sin(time+seed*26))*dt;
          if (collected) p.x+=(tx-p.x)*dt*1.72;
          p.x=(p.x+1)%1;
          p.y=(p.y+fall*dt)%1;
        }
      }
      const blink=.5+.5*Math.sin(3*time+i);
      const size=fog*(2.2+3.5*seed+blink);
      const power=(.56+.49*blink)*(ball ? 1+z*.38 : .86)*(burst ? clamp((1.56-t)*1.7) : .94);
      const color=i%8===1 ? honey : i%5===0 ? lilac : seed<.53 ? white : ice;
      dot(p.x*w,p.y*h,z,i%37===0 ? -4.8*size : size,color,power);
      if (!ball && !burst && !collected && i%12===0) {
        for(let n=0;n<6;n++) {
          const a=time*.47+i+n*tau/6;
          for (let j=1;j<=3;j++){
            const r=j*size*.51;
            dot(p.x*w+r*Math.cos(a),p.y*h+r*Math.sin(a),z,3.6,white,power*.76);
          }
        }
      }
    }
    if(!burst){
      dot(x,y,0,radius*2.9,ice,ball ? .48 : .22);
      if(ball) {
        for(let i=0;i<320;i++){
          const a=i*tau/320;
          const r=radius*1.02;
          dot(x+Math.cos(a)*r,y+Math.sin(a)*r,0,4+Math.sin(a*5+time)*1.4,white,.7*ease(t));
          const b=a+time,r2=r*1.23;
          dot(x+Math.cos(b)*r2,y+(.37*Math.sin(b)-.27*Math.cos(b))*r2,0,3.6,honey,(.53+.44*Math.sin(4.*a))*ease(t));
        }
      } else {
        for(let i=0;i<180;i++) {
          const q=i/90-1;
          dot(x+radius*q,y+radius*(.41-.48*q*q),0,4+4*Math.sin(i*2+time),honey,.55);
        }
      }
    } else if(t>1.55) {
      const last=cursor;
      phase="collect";phaseAt=clock;
      resetSnow();cursor=last;instructions();menuState();
    }
  }

  function ink(x,y,control) {
    if(mode!=="ink") return;
    if(!drawing) {
      drawing=[];
      strokes.push(drawing);
      menuState();
    }
    lastInk=clock;
    const last=drawing.at(-1);
    const count=last ? Math.ceil(Math.hypot(x-last.x,y-last.y)/2.8) : 1;
    for(let i=1;i<=count;i++) {
      const t=i/count,s=1-t;
      let px=last ? last.x*s+x*t : x;
      let py=last ? last.y*s+y*t : y;
      if(control && last) {
        px+=s*t*(2*control.x-last.x-x);
        py+=s*t*(2*control.y-last.y-y);
      }
      drawing.push({x:px,y:py,w,h});
    }
    if(strokes.reduce((n,line)=>n+line.length,0)>3650) {
      if(strokes.length>1) strokes.shift();
      else drawing.splice(0,240);
    }
  }
  // A single stray fingertip should neither start a stroke nor draw a chord
  // across the page. Confirm the next sample before committing a new path.
  let pen;
  function lift() {
    if(pen && drawing) ink(pen.x,pen.y);
    pen=drawing=null;
  }
  function write(x,y,now) {
    const dt=now-pointTime;
    if(dt>240) lift();
    if(!pen) {pen={x,y};return;}
    pen.lifting=false;
    const d=Math.hypot(x-pen.x,y-pen.y);
    const jump=unit*Math.min(.215,.092+dt*.00145);
    if(d>jump || (dt>140 && d>unit*.085)) {
      const prev=pen.jump;
      if(!prev || Math.hypot(x-prev.x,y-prev.y)>jump) {
        pen.jump={x,y};
        return;
      }
      lift();
      pen=prev;
    }
    pen.jump=null;
    if(!drawing) ink(pen.x,pen.y);
    if(d<Math.max(2,unit*.0045)) return;
    // Damp small movements more than quick strokes. Join consecutive
    // midpoints with a quadratic curve and flush its tail on pen-up.
    const k=clamp(1-Math.exp(-dt/(62-43*clamp(d/(unit*.06)))),.24,.94);
    const next={x:pen.x+(x-pen.x)*k,y:pen.y+(y-pen.y)*k};
    ink((pen.x+next.x)/2,(pen.y+next.y)/2,pen);
    pen=next;
  }
  function finish() {
    if (!strokes.length || mode!=="ink") return;
    lift();
    mode=page.dataset.play="finish";
    finger.hidden=true;
    finishAt=clock;menuState();choose("tree",true);
  }
  function writing(time) {
    const {dot}=lights;
    let j=0;
    const delay=mode==="finish" ? (clock-finishAt)/1000 : -1;
    const total=strokes.reduce((n,line)=>n+line.length,0);
    for(const line of strokes) for(const pt of line) {
      const z=Math.sin(j*319.255)*.5+.5;
      const a=5.342*j+time*3;
      const t=clamp((delay-.38-j/total*.41)/.97);
      const r=unit*(.24*(1-t)+.06)*Math.sin(Math.PI*t);
      const s=t*t*(3-2*t);
      const px=w*(pt.x/pt.w*(1-s)+(w/h>1.1 ? .576 : .5)*s)+r*Math.cos(a);
      const py=h*(pt.y/pt.h*(1-s)+(.24+.54*z)*s)+r*Math.sin(a);
      const glow=(.7+.28*Math.sin(4*time+j*.18))*(1-s);
      dot(px,py,z,j%18===1 ? -21 : 6.6,honey,glow);
      dot(px,py,z,18,gold,glow*.25);
      const off=(3+z*8)*Math.sin(a*.14);
      dot(px+off*Math.cos(a),py+off*Math.sin(a),z,3.2+z,white,glow*.66);
      j++;
    }
    if(mode==="finish" && delay>1.76) {
      particles.illuminate();
      exit(false);
    } else if(mode==="ink" && !drawing && strokes.length && clock-lastInk>2800) finish();
  }

  let drag,moved=false;
  function nearest(x,y) {
    let best=Math.max(46,unit*.121),item;
    for (const b of items) {
      if (!b.visible) continue;
      const d=Math.hypot(b.x-x,b.y-y);
      if (d<best) {best=d;item=b;}
    }
    return item;
  }
  function handFrame(hand) {
    if(!mode || mode==="finish" || drag || document.querySelector("dialog[open]")) return;
    if(page.dataset.album==="open") {
      if(!hand?.pair) {initialSpan=undefined;return;}
      const {span}=hand.pair;
      initialSpan??=span;
      if(span<initialSpan*.67) {close();return;}
      zoom=clamp(zoom*span/initialSpan,1,2.24);
      initialSpan=span;
      album.style.setProperty("--inspect",zoom.toFixed(3));
      if(zoom===1 && hand.duo.zoom<.74) close();
      return;
    }
    if(!hand?.support || !album.hidden) {releaseAt=undefined;return;}
    const {support,tip,now}=hand;
    lastHand=now;
    const px=clamp(.5+(.5-tip.x)*1.55)*w,py=clamp(.5+(tip.y-.4)*1.6)*h;
    const x=clamp(.5+( .5-support.palm.x)*1.6),y=clamp(.5+(support.palm.y-.5)*1.42);
    if(mode==="snow") {collect(x,y);return;}
    if(grip) {
      const open=support.raw!=="photo" && support.raw!=="close" && (support.tipGap>.44 || support.raw==="ready");
      if(!open) releaseAt=undefined;
      else {
        releaseAt??=now;
        if(now-releaseAt>=70) {reveal(grip);successUntil=clock+680;}
      }
      return;
    }
    if (support.pointing) {
      finger.hidden=false;
      if(mode==="ink") {
        write(px,py,now);
        finger.style.transform="translate3d("+pen.x+"px,"+pen.y+"px,0) translate(-50%,-50%)";
      } else {
        const snap=aim.point(items,px,py,Math.max(56,unit*.15),now);
        progress=snap.progress;
        finger.style.transform="translate3d("+snap.x+"px,"+snap.y+"px,0) translate(-50%,-50%)";
        select(aim.locked);
        speed=0;
      }
      pointTime=now;
    } else {
      // Let a contact that started inside the lock window finish voting.
      if(aim.locked && now<=aim.until && support.raw==="photo") aim.until=Math.max(aim.until,now+360);
      if(now-pointTime>105) {finger.hidden=true;progress=0;}
      if(mode==="ink" && pen) {
        if(pen.lifting && now-pointTime>105) lift();
        else pen.lifting=true;
      } else if(mode==="orbit" && !selected && support.raw==="scatter" && hand.pose==="scatter") {
        speed=clamp((x-.5)*5.8,-2.3,2.3);
        targetLean=(y-.5)*1.27;
      }
    }
    if(items.length) instructions();
  }
  function gesture(action) {
    if (!mode) return false;
    if (page.dataset.album==="open") {
      if(action==="close") close();
      else if (action==="photo" && clock>=successUntil) open();
      return true;
    }
    if (action==="close") {exit();return true;}
    if(mode==="snow" && (action==="scatter" || action==="tree")) snowAction(action);
    if((mode==="orbit" || mode==="parcels") && action==="photo") {
      const target=aim.locked;
      if(!target?.visible || grip || !album.hidden || lastHand>aim.until) return true;
      finger.hidden=true;
      if(mode==="orbit") {
        grip=target;
        grip.button.dataset.held="";
        instructions();
      } else {
        reveal(target);
        successUntil=clock+780;
      }
    }
    return true;
  }
  function draw(now,dt,width,height,time) {
    if (!mode) return;
    w=width;h=height;unit=Math.min(w,h);center=.46*h;
    if(document.querySelector("dialog[open]")) return;
    clock+=dt*1000;
    if(!drag && (pen || !finger.hidden) && now-pointTime>240) {
      if(pen) lift();
      finger.hidden=true;
      progress=0;
    }
    if((grip && now-lastHand>750) || (aim.locked && !grip && now>aim.until) ||
       ((aim.locked || pen) && !cameraOn())) {
      if(pen) lift();
      clearAim();
      instructions();
    }
    if(selected && !aim.locked && clock>hoverUntil && !drag && album.hidden) select(null);
    if (!grip && Math.floor((clock-dt*1000)/300)!==Math.floor(clock/300)) instructions();
    if(mode==="orbit") orbit(dt,time);
    else if(mode==="parcels") parcels(time);
    else if(mode==="snow") snow(dt,time);
    else writing(time);
    lights.commit();
  }
  function pointer(e) {
    if(!mode || page.dataset.album==="open" || mode==="finish" || !e.isPrimary) return;
    if (page.hasAttribute("data-immersive") && e.target===field.querySelector("canvas")) return;
    const x=e.clientX,y=e.clientY;
    if(e.type==="pointerdown") {
      if(e.button!==0) return;
      if(pen) lift();
      if(aim.locked) clearAim();
      drag={x,y,last:x};
      moved=false;
      e.target.setPointerCapture(e.pointerId);
      if(mode==="ink") ink(x,y);
      else if(mode==="snow") collect(x/w,y/h);
    } else if(e.type==="pointermove") {
      if (drag) {
        moved||=Math.hypot(x-drag.x,y-drag.y)>7;
        if(mode==="orbit") {
          yaw+=(x-drag.last)*4.2/w;
          speed=clamp((x-drag.last)*.065,-2.8,2.8);
          targetLean=clamp((y-drag.y)/unit,-.54,.54);
          drag.last=x;
        } else if(mode==="ink") ink(x,y);
      }
      if(mode==="snow") collect(x/w,y/h);
      if(items.length && !drag && !aim.locked) {
        select(nearest(x,y));hoverUntil=clock+680;
      }
    } else {
      if(drag && !moved && e.type==="pointerup" && mode==="snow") snowAction();
      drawing=drag=null;
      targetLean=0;
    }
    e.stopPropagation();
  }
  for (const event of ["pointerdown","pointermove","pointerup","pointercancel"]) scene.addEventListener(event,pointer,true);
  for (const button of buttons) button.onclick=()=>enter(button.dataset.play);
  $("play-exit").onclick=()=>exit();
  undo.onclick=()=>{lift();strokes.pop();lastInk=clock;menuState();};
  done.onclick=()=>{if(mode==="ink") finish();else snowAction();};
  return {
    enter,exit,gesture,handFrame,
    bounds(index) {
      const item=items.find(b=>b.index===index);
      return item ? new DOMRect(item.x-item.size/2,item.y-item.size/2,item.size,item.size) : null;
    },
    refresh(){
      if(mode!=="orbit" && mode!=="parcels") return;
      objects.replaceChildren();
      clearAim();
      addItems();
    },
    get active(){return mode;},
    get feedback(){
      if(!mode) return;
      if(page.dataset.album==="open") return clock<successUntil ?
        {hint:"捏合成功 · 已打开",confirmed:true} : {hint:"双手缩放 · V 手势关闭"};
      if(mode==="ink") return {hint:drawing ? "收起食指换一笔" : "食指写字",confirmed:!!drawing};
      if(mode==="snow") return {hint:phase==="ball" ? "张开手掌放烟花" : "握拳聚成雪球"};
      if(items.length) return {hint:targetHint(),confirmed:!!grip,progress:aim.locked ? 1 : progress,target:aim.locked};
    },
    closeImage(){clearAim();initialSpan=undefined;zoom=1;album.style.removeProperty("--inspect");instructions();},
    key(e) {
      if(!mode || !album.hidden) return false;
      if(e.key==="Escape"){exit();return true;}
      if (e.target.closest("button")) return false;
      if(mode==="orbit" && ["ArrowLeft","ArrowRight"].includes(e.key)) {
        speed=(e.key==="ArrowLeft" ? 1 : -1)*3;return true;
      }
      if(e.key==="Enter" && !done.hidden && !done.disabled) {done.click();return true;}
      return false;
    }
  };
}
