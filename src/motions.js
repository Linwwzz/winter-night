// Keep the same target while the index curls into a pinch. A neighbouring
// object has to win by a margin and stay closer for several observations.
export function targetLock() {
  let candidate,since,away,last=-Infinity;
  return {
    locked:null,until:0,
    reset() { this.locked=candidate=null; this.until=0; away=undefined; },
    point(items,x,y,radius,now) {
      if(now>this.until) this.locked=null;
      let near,best=radius;
      for(const item of items) {
        if(item.visible===false || item.settled===false || item.alpha<.31) continue;
        const d=Math.hypot(item.x-x,item.y-y)-(item===this.locked ? .22*radius : 0);
        if(d<best) {best=d;near=item;}
      }
      if(near!==candidate || now-last>225) {candidate=near;since=now;}
      last=now;
      if(!near) {
        // Actively pointing elsewhere cancels the old lock. A finger
        // curling into a pinch stops pointing and keeps the grace period.
        away??=now;
        if(now-away>=260) this.reset();
        return {x,y,progress:0};
      }
      away=undefined;
      const hold=this.locked ? 160 : 85;
      if(near===this.locked || now-since>=hold) {
        this.locked=near;
        this.until=now+2900;
      }
      const progress=near===this.locked ? 1 : (now-since)/hold;
      const pull=.55+.45*progress;
      return {x:x+(near.x-x)*pull,y:y+(near.y-y)*pull,progress};
    }
  };
}

// The path is in screen coordinates, with positive y upwards. Keep one
// short stroke, then forget it on completion, a tracking gap or a large jump.
export function strokeTracker() {
  let path=[],until=0;
  return (x,y,now,aspect)=>{
    if (now<until) return;
    const last=path.at(-1);
    if (last) {
      const d=Math.hypot((x-last.x)*aspect,y-last.y)/Math.min(1,aspect);
      if (now-last.time>255 || d>.67) path=[];
      else if (d<.026) return;
    }
    path.push({x,y,time:now});
    while(path.length>112 || path[0].time<now-2900) path.shift();
    if(path.length<12 || now-path[0].time<330) return;
    let x0=x,x1=x,y0=y,y1=y;
    for (const p of path) {
      x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);
      y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);
    }
    const w=(x1-x0)*aspect,h=y1-y0;
    if (Math.min(w,h)<.29*Math.min(1,aspect) || w/h<.56 || w/h>1.85) return;
    const cx=(x0+x1)*.5,cy=(y0+y1)*.5;
    const distance=p=>Math.hypot((p.x-x)*aspect/w,(p.y-y)/h);
    let i=0;
    while (i<path.length*.3 && distance(path[i])>.19) i++;
    if (i>=path.length*.3 || now-path[i].time<315) return;
    let turn=0,travel=0,prev,mid=-1,left=-1,right=-1,base=0,error=0;
    for (let j=i;j<path.length;j++) {
      const p=path[j],a=2*(p.x-cx)*aspect/w,b=2*(p.y-cy)/h;
      const angle=Math.atan2(b,a);
      if (prev!==undefined) {
        const delta=Math.atan2(Math.sin(angle-prev),Math.cos(angle-prev));
        turn+=delta;
        travel+=Math.abs(delta);
      }
      prev=angle;
      if (Math.abs(a)<.15 && b>0) mid=mid<0 ? b : Math.min(mid,b);
      else if(a<-.28) left=Math.max(left,b);
      else if(a>.28) right=Math.max(right,b);
      if (b<-.60) base=Math.max(base,Math.abs(a));
      error+=Math.abs(1-Math.hypot(a,b));
    }
    if (Math.abs(turn)<5.06 || travel>9.5) return;
    const heart=left>.81 && right>.81 && mid>.02 && mid<.85 && base<.67;
    if (!heart && (error/(path.length-i)>.155 || mid<.70 && mid>0)) return;
    until=now+1000;
    path.length=0;
    return {action:heart ? "drawHeart" : "circle",x:cx,y:cy,r:(w+h)/4};
  };
}

export function pairMotion() {
  let history=[],last=-Infinity,cooldown=0,cupSince,held=false,peak,locked=false;
  return (pair,duo,now)=>{
    if (!pair || now-last>185) {
      history.length=0;
      held=locked=false;
      cupSince=undefined;
    }
    if (!pair) return;
    last=now;
    if (pair.forming || pair.heart || duo.heart || duo.progress) {
      history.length=0;
      held=false;
      cupSince=undefined;
      cooldown=now+430;
      return;
    }
    // Use time, not frame count, for the different approach speeds.
    history.push({...pair,now});
    while(history[0].now<now-1480) history.shift();
    if (!pair.cup && !held) { cupSince=undefined;locked=false; }
    if (pair.cup && !locked && now>=cooldown) {
      cupSince??=now;
      if (!held && now-cupSince>285) {
        held=true;
        peak=pair.y;
      }
    }
    if (held) {
      peak=Math.min(peak,pair.y);
      const rise=history.find(v=>v.now>=now-365);
      if (pair.y-peak>.23 && pair.y-rise.y>.18) {
        held=false;
        locked=true;
        cooldown=now+1180;
        history.length=0;
        return "toss";
      }
      if (pair.cup || history.some(v=>v.cup && now-v.now<200)) return "hold";
      held=false;cupSince=undefined;
    }
    if (now<cooldown || history.length<4 || pair.cup) return;
    const first=history[0];
    const recent=history.find(v=>v.now>=now-340);
    const speed=(pair.span-recent.span)/Math.max(60,now-recent.now);
    const parallel=Math.abs(pair.angle-first.angle)<.38;
    if (!parallel) return;
    const expand=pair.span-recent.span;
    const middle=history.find(v=>v.now>recent.now && v.span>recent.span+.13*expand && v.span<pair.span-.13*expand);
    const spread=middle && expand>Math.max(.16*pair.short,.38*recent.span) &&
      speed>.00057*pair.short && now-recent.now>68 && Math.abs(recent.x-pair.x)<.35;
    // Wait for the palms to settle. While the gap is still closing the
    // fingers may be travelling towards a two-handed heart.
    const stop=history.find(v=>v.now>=now-200);
    const gather=now-first.now>470 && pair.span<first.span*.69 && pair.span>pair.unit*1.28 &&
      first.span-pair.span>.17*pair.short && now-stop.now>=85 &&
      Math.abs(pair.span-stop.span)<.026*pair.short;
    if (spread || gather) {
      history.length=0;
      cooldown=now+1030;
      return spread ? "explode" : "planet";
    }
  };
}

// Use a rolling window so a pause before moving cannot split a swipe in two.
export function palmTravel(samples,palm,now,windowMs,distance) {
  const last=samples.at(-1);
  if(last && now-last.now>210) samples.length=0;
  if(!palm) return;
  samples.push({x:palm.x,y:palm.y,now});
  while(now-samples[0].now>windowMs) samples.shift();
  const start=samples[0];
  if(samples.length<3 || now-start.now<75) return;
  const dx=start.x-palm.x,dy=start.y-palm.y;
  const horizontal=Math.abs(dx)>Math.abs(dy);
  const travel=horizontal ? dx : dy;
  if(Math.abs(travel)<distance) return;
  // An isolated tracking jump has no intermediate palm position.
  const axis=horizontal ? "x" : "y";
  const crossed=samples.some(p=>{
    const fraction=(start[axis]-p[axis])/travel;
    return fraction>.12 && fraction<.88;
  });
  if(crossed) return {dx,dy};
}

export function swipeTracker(){
  const samples=[];
  let until=0;
  return (p,now)=>{
    if (now<until) return;
    const move=palmTravel(samples,p,now,350,.28);
    if (!move || Math.abs(move.dx)<1.9*Math.abs(move.dy)) return;
    samples.length=0;
    until=now+720;
    return Math.sign(move.dx);
  };
}
