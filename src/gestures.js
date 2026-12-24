const distance = (a, b, ratio) => Math.hypot((a.x-b.x)*ratio,a.y-b.y);
const distance3 = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Fuse each observed pair of boundaries with its bone. Move only across the
// finger unless an actual tip edge also supplies a length measurement.
function refineFingers(hand,edges,reach) {
  if (!edges) return hand;
  const points=hand.slice();
  for (let finger=0;finger<5;finger++) {
    // A curled finger can hide its tip behind another finger.
    const weight=Math.min(1,(reach[finger]??1)/.85)**2;
    for (const k of [0,2]) {
      const j=5*finger+k;
      if (!edges[j] || !edges[j+1]) continue;
      const i=1+4*finger+k;
      const a=hand[i], b=hand[i+1];
      const dx=(edges[j].x+edges[j+1].x)*.5-(.4*a.x+.6*b.x);
      const dy=(edges[j].y+edges[j+1].y)*.5-(.4*a.y+.6*b.y);
      const tip=k===2 && edges[j+2];
      if (k===2) points[i]={...a,x:a.x+.5*weight*dx,y:a.y+.5*weight*dy};
      if (tip) {
        const inset=tip.diameter*.25;
        points[i+1]={...b,x:b.x+.4*weight*(tip.x-b.x-inset*(b.x-a.x)),y:b.y+.4*weight*(tip.y-b.y-inset*(b.y-a.y))};
      } else {
        points[i+1]={...b,x:b.x+.5*weight*dx,y:b.y+.5*weight*dy};
      }
    }
    // The middle segment has its own measured width. Move the two joints
    // only along its normal, leaving curl and fingertip depth independent.
    const j=27+2*finger,i=2+4*finger;
    if (edges[j] && edges[j+1]) {
      const a=hand[i],b=hand[i+1];
      for (const axis of ["x","y"]) {
        const delta=(edges[j][axis]+edges[j+1][axis])*.5-.4*a[axis]-.6*b[axis];
        for (const k of [i,i+1]) {
          if (points[k]===hand[k]) points[k]={...hand[k]};
          points[k][axis]+=.34*weight*delta;
        }
      }
    }
  }
  return points;
}

export function handSupport(hand,world,edges) {
  const palm={x:.35*hand[0].x,y:.35*hand[0].y};
  for (const i of [5,9,13,17]) {
    palm.x+=.1625*hand[i].x;
    palm.y+=.1625*hand[i].y;
  }
  const reach=[];
  if (world) {
    for (let base=1;base<21;base+=4) {
      const a=world[base],b=world[base+1],c=world[base+2],d=world[base+3];
      reach.push(distance3(a,d)/Math.max(.0001,distance3(a,b)+distance3(b,c)+distance3(c,d)));
    }
  }
  const unit=world && Math.max(distance3(world[0],world[9]),distance3(world[5],world[17]),.0001);
  const points=refineFingers(hand,edges,reach);
  return {points,palm,reach,edges,world,unit,tipGap:world && distance3(world[4],world[8])/unit};
}

// Use the rigid part of the hand. Depth compensates for a tilted palm, without using fingertip spread.
export function palmSize(hand,ratio) {
  const wrist=hand[0];
  const length=i=>Math.hypot(distance(wrist,hand[i],ratio),((hand[i].z??0)-(wrist.z??0))*ratio);
  return Math.hypot(length(5),length(9),length(13))/(Math.sqrt(3)*Math.max(1,ratio));
}

export function pinchGap(hand,ratio) {
  return distance(hand[4],hand[8],ratio)/Math.max(distance(hand[0],hand[9],ratio),distance(hand[5],hand[17],ratio),.001);
}

// Only learn from separated fingers with visible edges. Limit the correction
// so a briefly tilted hand cannot turn a loose gesture into a pinch.
function fingerProfile() {
  const widths=[];
  let offset=0;
  return ({points,edges},ratio,gap)=>{
    if (gap>.46 && edges) {
      const palm=Math.max(distance(points[0],points[9],ratio),distance(points[5],points[17],ratio),.001);
      for (const i of [2,7]) {
        if (!edges[i] || !edges[i+1]) continue;
        const width=distance(edges[i],edges[i+1],ratio)/palm;
        const delta=width-(i===2 ? .25 : .19);
        if (Math.abs(delta)>.085) continue;
        widths.push(delta);
        if (widths.length>21) widths.shift();
        if (widths.length>=7) {
          const median=widths.slice().sort((a,b)=>a-b)[widths.length>>1];
          offset+=.18*(Math.max(-.022,Math.min(.022,median*.55))-offset);
        }
      }
    }
    return offset;
  };
}

const bound=(value,low,high)=>Math.max(low,Math.min(high,value));
const median=values=>values.sort((a,b)=>a-b)[values.length>>1];

// Keep only scale-independent thresholds and a neutral camera distance.
// Discard the per-frame joints as soon as a step has been measured.
export function calibration() {
  const samples=[],values=[];
  let lastGood=-Infinity,firstGood=0;
  return (support,ratio,now)=>{
    const step=values.length;
    let value;
    if (now-lastGood>240) samples.length=0;
    if (support) {
      const {points:p,tipGap}=support;
      const span=(a,b)=>distance(p[a],p[b],ratio);
      const unit=Math.max(.001,span(0,9),span(5,17));
      const d=(a,b)=>span(a,b)/unit;
      const gap=d(4,8),size=palmSize(p,ratio);
      const folded=[12,16,20].filter(tip=>d(0,tip)<d(0,tip-2)+.17).length;
      const visible=size>.075 && p.every(q=>q.x>.005 && q.x<.995 && q.y>.005 && q.y<.995);
      if (visible && !(support.light<28)) {
        if (step===0 && ((!folded && gap>.57 && d(0,8)>1.4) ||
            (support.world && classify(p,ratio,"neutral",false,gap,support)==="scatter" && support.reach[4]>.83))) value=size;
        if (step===1 && folded===3 && d(0,8)<1.24 && d(5,8)<.65 && d(0,4)<1.45) value=d(0,8);
        if (step===2 && gap<.35 && !(tipGap>.35) && d(3,7)>gap+.035 && d(0,8)>1.16 &&
            d(5,8)>.31 && !support.edges?.[25]) value=gap;
        if (step===3 && folded>=2 && gap>.09 && gap<.77 && d(0,8)>1.13 && d(0,4)>1.2 &&
            (d(3,7)<gap-.035 || d(0,4)>d(0,6)+.3 && gap>.24)) value=gap;
      }
    }
    if (value!==undefined) {
      if (samples.length && Math.abs(value-samples[0])>(step===0 ? .052 : .13)) samples.length=0;
      if (!samples.length) firstGood=now;
      lastGood=now;
      samples.push(value);
    }
    // At low capture rates five clear readings may already span half a
    // second. At higher rates insist on a comparable hold.
    if (samples.length>=5 && lastGood-firstGood>=370) {
      values.push(median(samples));
      samples.length=0;
    }
    if (values.length<4) return {step:values.length,progress:samples.length ? Math.min(.95,samples.length/5,(lastGood-firstGood+65)/435) : 0};
    const [size,curl,pinch,heart]=values;
    return {step:4,progress:1,profile:{
      size:bound(size,.075,.5), fist:bound((curl-.94)*.3,-.06,.075),
      pinch:bound((pinch-.14)*.48,-.035,.06),heart:bound((heart-.4)*.29,-.085,.1)
    }};
  };
}

export function classify(hand, ratio, previous, canOpenGift=false, gap,support=handSupport(hand)) {
  const {points,reach,tipGap,edges,world,unit}=support;
  gap??=pinchGap(points,ratio);
  const d = (a,b) => distance(points[a],points[b],ratio);
  const width=d(5,17), length=d(0,9);
  const scale = Math.max(length,width,.001);
  // Palm-relative distances in 3D stay usable when a hand turns edge-on.
  const span=(a,b)=>world ? distance3(world[a],world[b])/unit : d(a,b)/scale;
  const extension = base => {
    const straight=reach[(base-1)/4];
    const tip=base+3, joint=base+1;
    const outward=span(0,tip)-span(0,joint);
    if (straight<.56 || outward<-.05) return false;
    if (straight>.90 && outward>.20 && span(0,tip)>1.34) return true;
    const projected=(d(0,tip)-d(0,joint))/scale;
    return projected>(outward<.12 ? .30 : .20) && d(joint,tip)>.57*(d(joint,tip-1)+d(tip-1,tip));
  };
  const index = extension(5);
  const middle=extension(9), ring=extension(13), pinky=extension(17);
  const tail=Number(middle)+Number(ring)+Number(pinky);
  const {fist=0,heart=0}=support.profile || {};
  // A turning palm can put the thumb and index on top of each other in
  // the image. Trust four straight fingers and a clearly separated 3D thumb.
  if (world && gap<.56 && index && tail===3 && Math.min(reach[1],reach[2],reach[3],reach[4])>.93 &&
      tipGap>.72 && span(4,9)>.68 && span(4,5)>.47 && span(8,20)>.52) return "scatter";
  // Look for four curled fingers even when the thumb projects past the fist.
  if (world && previous!=="heart" && previous!=="photo" && !index && !tail &&
      reach[1]<.73 && span(5,8)<.57 && span(0,8)<1.16 &&
      span(0,4)<1.48 && [8,12,16,20].every(i=>span(0,i)<span(0,i-2)-.035)) return "tree";
  // The thumb often overlaps a curled index finger in a fist.
  if (world && !index && !tail && span(0,8)<1.14+Math.max(0,fist) && span(5,8)<.60 &&
      span(0,4)<1.32 && d(5,8)<.60*scale && d(0,4)<1.4*scale) return "tree";
  // While closing a fist the thumb can still be high, but the curled
  // fingertip is already against the base of the index, unlike a small heart.
  if (world && !tail && reach[1]<.78 && d(5,8)<.38*scale && span(0,8)<1.15 &&
      span(0,4)<1.38 && d(0,4)<1.6*scale) return "neutral";
  // Fingers crossing at different depths are not a pinch.
  const opening=edges?.[25] && edges[26] ? distance(edges[25],edges[26],ratio)/scale : 0;
  const contactGap=gap-(support.pinchOffset||0);
  const pinch=tipGap>(previous==="photo" ? .42 : .32+Math.max(0,support.profile?.pinch||0)*.5) ? "neutral" : opening>.05 ? "ready" : "photo";
  // A finger heart opens beyond the crossing. A pinch narrows towards the tips.
  const jointGap=d(3,7)/scale;
  // A side view may separate the projected tips. Require convergence in
  // both views, an index outside the fist, and no visible air gap.
  if (world && tipGap<.25 && contactGap<.35 && jointGap>gap+.07 &&
      span(3,7)>tipGap+.12 && span(0,8)>1.17 && span(5,8)>.40 && !edges?.[25]) return "photo";
  if (tail===0 && gap>.11+Math.min(0,heart)*.5 && gap<.66+Math.max(0,heart) && jointGap<gap-.08-Math.min(0,heart)*.4 &&
      d(0,4)>1.14*scale && d(0,8)>1.09*scale) return "heart";
  // A tucked thumb beside the middle finger distinguishes pointing from an open pinch.
  support.pointing=index && tail===0 && gap>.42 && span(4,8)>.48 &&
      span(0,12)<1.18 && span(8,12)>.53 && span(0,8)>1.34+Math.min(0,support.style?.tip||0) &&
      (span(4,12)<.58 || span(4,9)<.68 || (span(0,4)<1.28 && span(4,9)<.98));
  if (canOpenGift && support.pointing) return "unbox";
  // In profile, bent fingertips can project closer to the wrist than their knuckles.
  // Check the thumb against the folded fingers instead of requiring a straight index.
  const profile=tail===0 && width<.8*scale && d(4,9)>.65*scale &&
    (d(0,4)<1.10*scale || previous==="ready" || previous==="photo") &&
    d(4,17)>.81*scale && d(4,12)>.48*scale && d(0,4)>.75*scale;
  if (profile && contactGap<.32 && d(8,9)>.47*scale && d(5,8)>.33*scale) return pinch;
  if (profile && gap>=.32 && gap<.94 && d(8,9)>.44*scale && d(0,8)>.95*scale) return "ready";
  // A sideways pinch folds the index toward the wrist, but both tips stay outside the palm.
  const outside=d(4,9)>.74*scale && d(8,9)>.72*scale &&
    d(5,8)>.54*scale && d(4,5)>.56*scale;
  if (outside && tail===0 && d(0,4)<1.6*scale && d(0,8)>1.02*scale) {
    if (contactGap<.31) return pinch;
    if (gap<1.22 && d(0,4)>1.02*scale) return "ready";
  }
  // Compare to the wrist so turning the hand doesn't turn a heart into a pinch.
  const thumbReach = (d(0,4)-d(0,6))/scale;
  const crossed = d(2,6)<.39*scale && length<.8*scale && d(5,8)>.82*scale;
  if (gap<.63+Math.max(0,heart) && (crossed || (tail===0 && thumbReach>.26 && d(4,6)>.34*scale))) {
    if (d(0,8)>1.13*scale && (index || previous==="heart")) return "heart";
    return "neutral";
  }
  if (!index && tail===0 && d(4,5)>.54*scale && d(0,4)>1.3*scale && d(0,4)>d(0,8)+.12*scale) {
    return gap<.6 && d(0,8)>1.14*scale && d(4,6)>.23*scale ? "heart" : "neutral";
  }
  const pinchLimit = previous==="photo" ? .34 : .26;
  // In a fist the fingertips can overlap, but the index is curled back towards the palm.
  const pinching=index || tail>=2 || (d(0,8)>1.28*scale && d(0,8)>d(0,6)+.06*scale);
  if (contactGap<pinchLimit && pinching && d(0,8)>1.05*scale && d(0,8)<2*scale && (d(4,6)>.29*scale || d(0,8)>d(0,6))) return pinch;
  if (index && middle && !ring && !pinky && span(4,8)>.42 &&
      Math.max(d(8,12)/scale,span(8,12))>.28 && span(12,16)>.43) return "close";
  // A side-on pinch can look like an open hand as the fingertips separate.
  if (index && width<.45*scale && d(12,20)<.61*scale) return "neutral";
  // A tucked pinky can be tracked on top of an extended finger in a small camera feed.
  if (index && middle && ring && gap>.44) {
    const gap12=d(8,12);
    const spread=d(12,20)/Math.max(.001,gap12);
    const crowdedTips=gap12>(previous==="gift" ? .74 : .86)*scale && spread>.76 && spread<1.45 &&
      width>.65*scale && (world ? span(4,9)<.53 : d(4,5)<1.12*scale);
    if ((!pinky || crowdedTips) && span(4,8)<1.47 && span(4,5)<1.18) return "gift";
  }
  if (index && tail>=2 && gap>.44) return "scatter";
  if (!index && tail===0 && !outside && d(0,4)<1.4*scale && d(0,8)<(1.36+fist)*scale) return "tree";
  return "neutral";
}

// Treat off-image predictions as occlusion. A missing observation cannot
// count as a release or a vote for another pose.
const outside=p=>p.x<-.008 || p.x>1.008 || p.y<-.008 || p.y>1.008;
function handAdvice({points,light,world,tipGap},ratio) {
  const size=Math.max(distance(points[0],points[9],ratio),distance(points[5],points[17],ratio))/Math.max(1,ratio);
  // The unused fingers may go past the top of a portrait camera while
  // the thumb and forefinger are still fully visible for a pinch.
  const contact=world && tipGap<.40 && pinchGap(points,ratio)<.38;
  if (points.some((p,i)=>(i<=8 || !contact) && outside(p)))
    return size>.34 ? "手掌退后一点" : "请露出完整手指";
  if (size<.047) return "手掌靠近一点";
  if (light<19) return "请给手掌补光";
}

// Near edge-on, the detector sometimes interchanges the index and middle
// fingers. Require an observed release on that side before trusting another
// fingertip, and use the same contact for both recognition and re-arming.
export function gestureTracker(onGesture,onProgress,personal) {
  const accept=gestureLatch(onGesture,onProgress);
  let pose="missing",lastHand=-Infinity,sideOpen=-Infinity,profile;
  return (support,ratio,now,canOpenGift,intent)=>{
    if (!support) return pose=accept("missing",now);
    support.advice=handAdvice(support,ratio);
    const pen=intent==="ink" || intent==="spells";
    const aiming=intent==="aim" || intent==="pick";
    // A tilted hand can look small in projection even with a clear 3D index.
    if((pen || aiming) && support.world && support.light>=38 && !support.points.some(outside) &&
        palmSize(support.points,ratio)>=.036) support.advice="";
    // Snow follows the palm even when extended fingertips leave the frame.
    // Only count a pose if at least three fingers agree in 3D.
    if(intent==="snow" && support.world && !(support.light<24) &&
        [0,5,9,13,17].every(i=>!outside(support.points[i])) && palmSize(support.points,ratio)>.065) {
      const {world,unit,reach}=support;
      const radial=i=>distance3(world[i],world[0])/unit;
      let open=0,closed=0;
      for(let k=1;k<=4;k++){
        const delta=radial(k*4+4)-radial(k*4+2);
        if(reach[k]>.79 && delta>.12) open++;
        if(delta<-.07 && radial(k*4+4)<1.33) closed++;
      }
      if(open>=3 || closed>=3) {
        support.advice="";
        support.raw=open>=3 ? "scatter" : "tree";
        return pose=accept(support.raw,now,pinchGap(support.points,ratio),support.tipGap,0,true);
      }
    }
    const cropped=support.advice && support.points.some(outside);
    if (support.advice && (!cropped || support.points.slice(0,9).some(outside))) {
      // Pointing needs a visible index, not a fully framed wrist. Keep
      // selection available near the edge without allowing an unbox command.
      if (cropped && !canOpenGift && !support.points.slice(5,9).some(outside) &&
          support.light>=28) {
        classify(support.points,ratio,pose,false,undefined,support);
        if (support.pointing) {
          support.advice="";
          return pose=accept("neutral",now,pinchGap(support.points,ratio),support.tipGap);
        }
      }
      // Even if a fingertip leaves the frame, visible separated knuckles
      // and a large measured 3D gap can establish release. Never fire here.
      const {points:p,tipGap}=support;
      if (cropped && tipGap>.62 && !outside(p[3]) && !outside(p[6]) &&
          distance(p[3],p[6],ratio)>.44*distance(p[0],p[9],ratio))
        return pose=accept("neutral",now,pinchGap(p,ratio),tipGap);
      return pose=accept("missing",now);
    }
    if (now-lastHand>850) profile=fingerProfile();
    if (now-lastHand>300) sideOpen=-Infinity;
    lastHand=now;
    const {points,world,unit,edges}=support;
    const d=(a,b)=>distance(points[a],points[b],ratio);
    const width=d(5,17),scale=Math.max(.001,d(0,9),width);
    let gap=d(4,8)/scale,depth=support.tipGap;
    support.profile=support.style ? {
      fist:(personal?.fist||0)+support.style.fist,
      heart:(personal?.heart||0)+support.style.heart,
      pinch:(personal?.pinch||0)+support.style.pinch
    } : personal;
    const size=scale/Math.max(1,ratio);
    const tilt=width/scale;
    const far=bound((.135-size)/.07,0,1);
    const dim=bound((63-(support.light??100))/34,0,1);
    // A distant tip spans fewer pixels. Only ease contact when depth and
    // the gap between the actual finger edges agree, never on overlap alone.
    const verified=depth!=null && depth<.20 && !edges?.[25] && tilt>.48;
    const offset=verified ? .024*far : -.015*dim;
    support.pinchOffset=bound(profile(support,ratio,gap)+(support.profile?.pinch||0)+offset,-.044,.066);
    let state=classify(points,ratio,pose,canOpenGift,gap,support);
    // Follow the index when the wrist turns or the thumb moves off the palm.
    if(pen || aiming) {
      const length=(a,b)=>world ? distance3(world[a],world[b])/unit : d(a,b)/scale;
      const bent=[12,16,20].every(i=>length(0,i)<length(0,i-2)+.19);
      const straight=bent && length(5,8)>.63 && length(8,12)>.48 &&
        (world ? support.reach[1]>.81 && length(0,8)>1.04 : length(0,8)>1.36);
      support.penUp=length(5,8)<.48 || (!straight && length(0,8)<1.19) ||
        length(4,8)<(aiming ? .50 : .28) || state==="scatter" || state==="close" || state==="photo";
      support.pointing=!support.penUp && (support.pointing || straight);
    }
    const lockGap=world && depth<.23 && distance3(world[3],world[7])/unit>depth+.15 ? .425 : .355;
    const lockedContact=intent==="pick" && gap<lockGap+support.pinchOffset && depth<.325 &&
        d(3,7)>scale*(gap+.04) && d(5,8)>.32*scale && d(0,8)>1.04*scale && !edges?.[25];
    if(lockedContact) state="photo";
    // When a finger heart reaches the edge, a partly hidden fingertip may
    // collapse onto the palm. Wait for a clearly framed fist before switching.
    if (pose==="heart" && state==="tree") {
      const margin=p=>Math.min(p.x,1-p.x,p.y,1-p.y);
      if (Math.min(margin(points[4]),margin(points[8]))<Math.min(.065,size*.22)) state="neutral";
    }
    if (world && width<.57*scale) {
      const adjacent=d(4,12)/scale,adjacentDepth=distance3(world[4],world[12])/unit;
      if (gap>.82 && depth>.72 && adjacent>.72) sideOpen=now;
      if ((now-sideOpen<1200 || pose==="photo") && width<.52*scale && gap>.33 &&
          (state==="neutral" || state==="ready" || state==="scatter") &&
          adjacent<.18 && adjacentDepth<.44 && adjacent+adjacentDepth<.52 &&
          d(0,4)>1.21*scale && d(0,12)>1.16*scale && d(3,11)>.13*scale &&
          d(8,12)>.32*scale && !edges?.[25]) {
        gap=adjacent;
        depth=adjacentDepth;
        state="photo";
      }
    }
    // The side-on release above still supplies evidence for the next
    // pinch. Don't select a shape from cropped fingers.
    if (cropped && state!=="photo") {
      state="neutral";
      // Only non-index fingers are outside here. Keep a visible pen moving.
      if(pen && support.pointing && support.light>=28 && size>=.047) support.advice="";
    }
    support.raw=state;
    // Require slightly more evidence for uncertain frames. A clear 3D
    // contact can still advance promptly, including a sideways pinch.
    const uncertainty=Math.max(dim,far, bound((.47-tilt)/.22,0,1));
    const clear=world && (state==="photo" && verified && gap<.18 ||
      state==="heart" && d(3,7)+.12*scale<d(4,8) && gap>.17 ||
      state==="close" && d(8,12)>.46*scale);
    const contact=state==="photo" && depth<.23 && gap<.33 && !edges?.[25] &&
      d(3,7)>(gap+.08)*scale && d(5,8)>.36*scale;
    const extra=contact ? -74 : clear ? -36+36*uncertainty : state==="photo" && depth<.32 ? 0 : Math.round(58*uncertainty);
    return pose=accept(state,now,gap,depth,extra,lockedContact ||
      (intent==="pick" && state==="photo" && gap<.24 && depth<.25) ||
      (intent==="snow" && (state==="tree" || state==="scatter")));
  };
}

export function gestureLatch(onGesture,onProgress) {
  let candidate, since=0, latched="neutral";
  let lastTime=0, photoLocked=false, releaseStart, lastPhoto=-Infinity, lastHeart=-Infinity, crossing=-Infinity;
  const recent=[];
  return (state, now, gap, tipGap, extra=0, direct=false) => {
    // Re-arm only after a real release, even if tracking flickers during a pinch.
    if (now-lastTime>450) {
      recent.length=0;
      releaseStart=undefined;
      candidate=undefined;
    }
    lastTime=now;
    // Withdrawing a finger heart briefly brings both tips together.
    // A partial finger heart can pass through contact before the tips cross.
    // Block that contact, but re-arm as soon as an open pinch is visible.
    if (state==="heart" && recent.at(-1)?.state==="heart") crossing=now;
    if (gap>.56 && (tipGap==null || tipGap>.42)) crossing=-Infinity;
    if (!direct && state==="photo" && now-crossing<350) return latched;
    if (state==="heart" && latched==="heart") lastHeart=now;
    if (!direct && now-lastHeart<420 && (state==="photo" || state==="ready")) return latched;
    const released=gap>.38 && (tipGap===undefined || tipGap>.28);
    if (photoLocked && (released || (gap===undefined && state==="neutral"))) {
      releaseStart??=now;
      // A slight, short-lived increase can be tracking noise as a hand turns.
      const clear=gap>.48 && (tipGap===undefined || tipGap>.36);
      if (now-releaseStart>=(clear ? 65 : 165)) {
        photoLocked=false;
        if (latched==="photo") latched="ready";
        recent.length=0;
        candidate=undefined;
      }
    } else releaseStart=undefined;
    // Fast paging needs two clear contacts. If tracking alternates between
    // the index and middle finger, wait for a stable pinch instead.
    const contact=state==="photo" && (tipGap===undefined || tipGap<.21);
    const quickPinch=contact && latched==="ready" && recent[recent.length-1]?.contact;
    recent.push({state,now,contact});
    if (recent.length>4) recent.shift();
    // Count the first matching frames towards the hold, even at low camera FPS.
    const votes=recent.filter(frame=>frame.state===state);
    const delay=direct ? 72 : state==="ready" ? 0 : state==="missing" ? 300 :
      state==="neutral" ? (latched==="heart" ? 650 : 165) : extra+(
      state==="gift" ? 205 : state==="photo" ? (contact && tipGap!=null && gap<.17 ? 175 : 215) :
      state==="tree" ? (latched==="missing" ? 315 : 200) : 165);
    if (onProgress && state!==latched && votes.length>=2 && delay && !(state==="photo" && photoLocked)) {
      const held=now-(state===candidate ? since : votes[0].now);
      onProgress(state,Math.min(.92,votes.length/3,held/delay));
    }
    const consecutive=direct && recent.at(-2)?.state===state && now-recent.at(-2).now<175;
    if (!quickPinch && !consecutive && votes.length<3) {
      if (!recent.some(frame=>frame.state===candidate)) candidate=undefined;
      return latched;
    }
    if (state==="photo" && !quickPinch && !direct && recent.slice(-3).some(frame=>frame.state==="ready")) return latched;
    if (state!==candidate) {
      candidate=state;
      since=votes[0].now;
    }
    // An occluded pinky can briefly reappear while the other three fingers stay up.
    if (state==="scatter" && recent.some(frame=>frame.state==="gift")) return latched;
    if (state!==latched && (quickPinch || now-since>=delay)) {
      if (state==="photo" && photoLocked) {
        // Show the release hint again after an occlusion, without paging.
        latched="photo";
        return latched;
      }
      if (state==="photo" && now-lastPhoto<360) return latched;
      latched=state;
      if (state==="heart") lastHeart=now;
      if (state==="photo") {
        photoLocked=true;
        lastPhoto=now;
      }
      if (state!=="neutral" && state!=="missing" && state!=="ready") onGesture(state);
    }
    return latched;
  };
}

// Project both hands onto the line between their palms. Ordering by position
// keeps mirror mode and changes in the detector's result order equivalent.
export function handPair(a,b,ratio) {
  if (a.palm.x>b.palm.x) [a,b]=[b,a];
  const left=a.points,right=b.points;
  const dx=(b.palm.x-a.palm.x)*ratio,dy=b.palm.y-a.palm.y;
  const span=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
  const extent=p=>Math.max(distance(p[0],p[9],ratio),distance(p[5],p[17],ratio));
  const small=extent(left),large=extent(right),unit=(small+large)*.5;
  if (unit<.035 || span<.76*unit || Math.min(small,large)<.43*Math.max(small,large)) return;
  const across=(p,q)=>((p.x-q.x)*ratio*dx+(p.y-q.y)*dy)/span;
  const down=(p,q)=>((p.y-q.y)*dx-(p.x-q.x)*ratio*dy)/span;
  const gap=i=>distance(left[i],right[i],ratio)/unit;
  const inward=i=>across(left[i],a.palm)>.15*unit && across(b.palm,right[i])>.15*unit;
  // Two contacts and an open space between them distinguish a heart from
  // fingertips touching in a clap, fists, prayer hands or two single pinches.
  const top=gap(8)<=gap(12) ? 8 : 12;
  const arch=Math.abs(angle)<.83 && inward(4) && inward(top) &&
    [left,right].every(p=>down(p[4],p[top])>.30*unit &&
      down(p[4],p[top])<2.35*unit && distance(p[4],p[top],ratio)>.49*unit) &&
    distance(left[5],right[5],ratio)>unit*.85;
  const forming=arch && gap(4)<1.82 && gap(top)<1.82;
  const shape=forming && gap(4)<.79 && gap(top)<.79 && gap(4)+gap(top)<1.34;
  // A bowl has opposing, upward turned palms. The fingers point inwards
  // but leave a gap above the thumbs for the floating heart.
  const bowl=(p,sign)=>{
    const inside=sign*across(p[12],p[0])/unit;
    const height=down(p[0],p[12])/unit;
    return inside>.77 && height>-.18 && height<1.63 &&
      distance(p[9],p[12],ratio)>.43*unit && sign*across(p[9],p[0])>.24*unit;
  };
  const cup=!shape && Math.abs(angle)<.49 && span<3.94*unit && gap(8)>.29 &&
    gap(12)<2.24 && bowl(left,1) && bowl(right,-1);
  // Mirror the camera once. Both texture and UI coordinates now share screen axes.
  return {heart:shape,forming,span,angle,unit,short:Math.min(1,ratio),cup,
    x:1-a.palm.x-b.palm.x,y:1-a.palm.y-b.palm.y,
    ax:1-2*a.palm.x,ay:1-2*a.palm.y,bx:1-2*b.palm.x,by:1-2*b.palm.y};
}

export function pairTracker() {
  let first,prev,last=-Infinity,since,count=0,latched=false,apart,confirmedAt;
  return (pair,now)=>{
    // A missed frame must not turn two touching hands into a page turn.
    if (!pair) return now-last<(latched ? 385 : 230) ? {releasing:true} : null;
    if (now-last>=(latched ? 385 : 230)) {
      first=pair;
      prev={zoom:1,twist:0};
      apart=undefined;
      count=0;
      latched=false;
    }
    last=now;
    if(apart!==undefined && now-apart>135) count=0;
    const held=pair.heart;
    let trigger=false;
    if (held) {
      if (!count++) since=now;
      if (!latched && count>=3 && now-since>=125) {
        trigger=latched=true;
        confirmedAt=now;
      }
      apart=undefined;
    } else {
      apart??=now;
      if (now-apart>110) count=0;
      // Briefly losing a contact while the arch is intact shouldn't replay the heart.
      if (now-apart>(pair.forming ? 530 : 240)) latched=false;
    }
    const zoom=1+(pair.span/first.span-1)*.87;
    const angle=pair.angle-first.angle;
    const rotation=angle-Math.round(angle/Math.PI)*Math.PI;
    const twist=Math.max(-1.28,Math.min(1.28,rotation*1.67));
    prev={zoom:(prev.zoom??1)*.44+.56*Math.max(.66,Math.min(1.36,zoom)),twist:(prev.twist||0)*.44+.56*twist};
    return {trigger,heart:latched,heldMs:latched ? now-confirmedAt : 0,progress:latched ? 1 : held ? Math.min(.95,(now-since)/125) : 0,
      zoom:held || latched ? 1 : prev.zoom,twist:held || latched ? 0 : prev.twist};
  };
}
