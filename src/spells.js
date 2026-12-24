const names=["星门","流星","松树","风雪","涟漪","礼物","烟花","星河"];
const hints=["食指画圈，打开星门","食指画五角星，召唤流星","张掌上推，种下松树","横向挥掌，扬起风雪","张掌下压，点亮涟漪","双手捧起，接住礼物","双手快速合拢，放烟花","双手旋转，让星河流动"];
const ice=[.42,.84,1],gold=[1,.67,.2],rose=[1,.22,.36],mint=[.2,1,.62],lilac=[.75,.45,1];
const tau=Math.PI*2;
export function spells(tools,particles,reduced) {
  let active,age,prev,path=[],follow,direction,confirmed=false;
  const buttons=names.map((name,i)=>{
    const b=document.createElement("button");
    b.textContent=name;
    b.title=hints[i];
    b.onclick=()=>cast(i);
    tools.append(b);
    return b;
  });
  function cast(i,dir=1) {
    active=i;
    direction=dir;
    age=0;prev=follow=null;path=[];confirmed=true;
    buttons.forEach((btn,n)=>btn.setAttribute("aria-pressed",String(n===i)));
    if(i===3) particles.gust(dir);
    if(i===6) for(let n=0;n<3;n++) particles.firework(.23+n*.27,.30+.16*(n%2),n*.29);
    if(i===4) particles.magic.sweep(dir,0);
  }
  function point(x,y,t) {
    const last=path.at(-1);
    if(last) {
      const gap=Math.hypot(x-last.x,y-last.y);
      if(t-last.t>390 || gap>.36) path=[];
      else if(gap<.009 || t-last.t<29) return;
    }
    path.push({x,y,t});
    while(path.length>210 || t-path[0].t>6200) path.shift();
    if(path.length<11) return;
    // Allow the finger to travel to the starting point. Test closure
    // relative to the size of the drawing, not to the whole display.
    let x0=x,x1=x,y0=y,y1=y;
    for(let i=path.length-2;i>=0;i--){
      const p=path[i];
      x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);
      y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);
      const w=x1-x0,h=y1-y0;
      if(path.length-i<11 || t-p.t<325 || Math.min(w,h)<.089 ||
          w/h<.27 || w/h>3.2 || Math.hypot((p.x-x)/w,(p.y-y)/h)>.16) continue;
      let winding=0,travel=0,angle,error=0,area=0;
      let prev=path.at(-1);
      for(let k=i;k<path.length;k++) {
        const a=(2*path[k].x-x0-x1)/w,b=(2*path[k].y-y0-y1)/h;
        const next=Math.atan2(b,a);
        area+=prev.x*path[k].y-prev.y*path[k].x;
        prev=path[k];
        if(k>i) {
          const turn=Math.atan2(Math.sin(next-angle),Math.cos(next-angle));
          winding+=turn;travel+=Math.abs(turn);
        }
        angle=next;
        error+=Math.abs(1-Math.hypot(a,b));
      }
      const turn=Math.abs(winding);
      if(turn>9.7 && turn<14.4 && travel-turn<3.7 && error/(path.length-i)>.22) return cast(1);
      // A star briefly closes small triangles. They cover much less of
      // their bounding box than a circle or an ellipse.
      if(turn>5.05 && turn<7.4 && travel-turn<2.5 && error/(path.length-i)<.2 &&
          Math.abs(area)/(2*w*h)>.65) return cast(0);
    }
  }
  function frame(hand) {
    if(age<.62) return;
    if(!hand) {prev=null;return;}
    const {support:s,now,pair}=hand;
    // When the fingertip turns towards the lens, the rest of the hand
    // still traces the arc. Keep the last fingertip offset during that turn.
    if(s?.points && (s.pointing || (follow && path.length && now-path.at(-1).t<210 && now-follow.now<1500 &&
        (s.raw==="neutral" || s.raw==="ready")))) {
      let x=0,y=0;
      for(const p of s.points) {x+=p.x;y+=p.y;}
      x/=s.points.length;y/=s.points.length;
      if(s.pointing) follow={x:hand.tip.x-x,y:hand.tip.y-y,now};
      point(1-x-follow.x,y+follow.y,now);
      prev=null;
      return;
    }
    if(s?.pointing) {point(1-hand.tip.x,hand.tip.y,now);prev=null;return;}
    if(pair || s?.raw==="scatter" || (s?.penUp && s.raw===hand.pose && s.raw!=="neutral")) {path=[];follow=null;}
    const p=pair || (s?.raw==="scatter" && s.palm);
    if(!p) {prev=null;return;}
    if(!prev || !!pair!==!!prev.span || now-prev.now>540) prev={...p,now};
    const dt=now-prev.now;
    if(pair) {
      if(pair.cup && dt>265) cast(5);
      else if(dt>60 && dt<420 && prev.span-p.span>1.4*p.unit && p.span<2.55*p.unit) cast(6);
      else if(Math.abs(p.angle-prev.angle)>.47 && dt>100) cast(7,Math.sign(p.angle-prev.angle));
    } else {
      const dx=prev.x-p.x,dy=prev.y-p.y;
      if(dt>50 && Math.max(Math.abs(dx),Math.abs(dy))>.18) cast(Math.abs(dx)>Math.abs(dy)?3:dy>0?2:4,Math.sign(dx)||1);
    }
  }
  function draw(dot,w,h,time,dt) {
    age+=dt;
    const unit=Math.min(w,h),t=reduced.matches ? 1 : age;
    const glow=Math.min(1,t*3.4),r=unit*.332*glow;
    const pixel=Math.max(1,Math.min(1.72,unit/570));
    if(path.length && performance.now()-path.at(-1).t>410) path=[];
    // Show the points the recogniser actually uses, including the start.
    for(let i=0;i<path.length;i++){
      const p=path[i],last=path[i-1]||p;
      const dx=(p.x-last.x)*w,dy=(p.y-last.y)*h;
      const n=Math.min(28,Math.ceil(Math.hypot(dx,dy)/3));
      for(let j=0;j<n;j++) dot(p.x*w-dx*j/n,p.y*h-dy*j/n,0,7*pixel,gold,.39+.53*i/path.length);
      if(!i || i===path.length-1) {
        dot(p.x*w,p.y*h,0,-32*pixel,ice,1.35);
        dot(p.x*w,p.y*h,0,42*pixel,gold,.35);
      }
    }
    if(confirmed && age<.9 && !reduced.matches) {
      for(let i=0;i<320;i++) {
        const a=tau*i/320;
        dot(w*.5+r*Math.cos(a)*(1+age),h*.475+r*Math.sin(a)*(1+age),0,12*pixel,gold,.82*(1-age));
      }
    }
    const count=unit>680 ? 2850 : 1820;
    for(let i=0;i<count;i++){
      const q=i/count,u=(i*.618034)%1,v=(i*.43291)%1,a=tau*u+t*.54*direction;
      let x,y,z,color,size=3.5+v*4;
      if(active===0) {
        const arc=a+q*1.65;
        const band=i%4===0 ? .74 : i%4===1 ? 1 : .74+.26*q;
        const radius=band+.048*Math.sin(6*arc-t*3)+.014*(v-.5);
        x=Math.cos(arc)*radius;y=Math.sin(arc)*radius;z=.27*Math.cos(3*arc+t)+.17*(q-.5);
        color=i%4===0 ? gold : i%4===1 ? mint : ice;
        size*=1.32+.55*Math.sin(4*arc-t*4);
      } else if(active===1) {
        const k=i%5,b=tau*k/5-1.57,c=b+tau*.4;
        x=Math.cos(b)*(1-q)+Math.cos(c)*q;y=Math.sin(b)*(1-q)+Math.sin(c)*q;
        z=(u-.5)*.18;color=gold;
        if(i%3===0) {
          const streak=i%17,tail=.24*q,f=(streak*.324+.59*t)%1-tail;
          x=4*(streak*.719%1)-1.05-1.42*f;y=3.2*f-1.65;z=v;
          size=q<.035 ? -24 : 8*(1-q);color=ice;
        } else size*=1.31;
      } else if(active===2) {
        const width=.10+q*.61+.095*Math.sin(29*q);
        x=Math.cos(a)*width;y=1.76*q-.94;z=Math.sin(a)*width;
        color=i%11===0?rose:i%5===1?gold:mint;
        if(!i) {x=z=0;size=-56;}
      } else if(active===3) {
        x=direction*(4*((q+.43*t*(.5+v))%1)-2);y=2.92*(u-.5)+.19*Math.sin(5*x+t);z=v-.5;
        color=ice;size=i%13?size:-24;
      } else if(active===4) {
        const wave=((i%4+t*1.65)%4+v*.046)*.36;
        x=wave*Math.cos(a);y=.32+.37*wave*Math.sin(a);z=wave*Math.sin(a);color=i%2?ice:gold;
      } else if(active===5) {
        const face=i%4*tau/4+t*.68,dx=1.26*(u-.5);
        x=dx*Math.cos(face)+.63*Math.sin(face);z=.63*Math.cos(face)-dx*Math.sin(face);
        y=1.23*(q-.5)-.11*z+.11*Math.sin(3*t);color=Math.abs(dx)<.095||q<.14?mint:rose;
        if(i%6===0) {x=.39*Math.sin(a);y=-.60-.25*Math.abs(Math.sin(a*2));color=gold;}
      } else if(active===6) {
        const f=(q+.58*t)%1;
        x=Math.cos(a)*f;y=Math.sin(a)*f+.47*f*f;z=v-.5;color=i%2 ? gold : rose;size*=1-f;
      } else {
        const arm=tau*(i%3)/3+7*q+t*direction+.47*u;
        x=Math.cos(arm)*q*1.37;z=Math.sin(arm)*q;
        y=z*.54-x*.28+(v-.5)*.13;color=i%4 ? lilac : ice;
      }
      const scale=1/(1-z*.25);
      const px=w*.5+x*r*scale,py=h*.475+y*r*scale;
      const brightness=glow*(.71+.51*u)*(path.length ? .55 : 1);
      dot(px,py,z,size*scale*pixel,color,brightness);
      if(i%12===1) dot(px,py,z,-pixel*(16+16*v),gold,brightness*.84);
      else if(i%5===2) dot(px,py,z,26*pixel,color,brightness*.17);
    }
  }
  return {reset(){cast(0);age=1;confirmed=false;},frame,draw,
    get feedback(){
      const done=confirmed && age<1.25;
      const hint=done ? names[active]+"已点亮" : path.length>4 ? "画回发光起点" : hints[active];
      return {mode:"spells",hint,confirmed:done,progress:done ? 1 : 0};
    },
    pointer(e,w,h){
    if(e.type==="pointerdown") {path=[];follow=null;}
    if(e.buttons) point(e.clientX/w,e.clientY/h,performance.now());
  }};
}
