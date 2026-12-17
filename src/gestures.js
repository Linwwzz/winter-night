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
  // The thumb often overlaps a curled index finger in a fist.
  if (world && !index && !tail && span(0,8)<1.14 && span(5,8)<.60 &&
      span(0,4)<1.32 && d(5,8)<.60*scale && d(0,4)<1.4*scale) return "tree";
  // Fingers crossing at different depths are not a pinch.
  const opening=edges?.[25] && edges[26] ? distance(edges[25],edges[26],ratio)/scale : 0;
  const pinch=tipGap>(previous==="photo" ? .42 : .32) ? "neutral" : opening>.05 ? "ready" : "photo";
  // A finger heart opens beyond the crossing. A pinch narrows towards the tips.
  const jointGap=d(3,7)/scale;
  if (tail===0 && gap>.11 && gap<.66 && jointGap<gap-.08 &&
      d(0,4)>1.14*scale && d(0,8)>1.09*scale) return "heart";
  // A tucked thumb beside the middle finger distinguishes pointing from an open pinch.
  if (canOpenGift && index && tail===0 && gap>.42 && span(4,8)>.48 &&
      span(0,12)<1.18 && span(8,12)>.53 && span(0,8)>1.34 &&
      (span(4,12)<.58 || span(4,9)<.68 || (span(0,4)<1.28 && span(4,9)<.98))) return "unbox";
  // In profile, bent fingertips can project closer to the wrist than their knuckles.
  // Check the thumb against the folded fingers instead of requiring a straight index.
  const profile=tail===0 && width<.8*scale && d(4,9)>.65*scale &&
    (d(0,4)<1.10*scale || previous==="ready" || previous==="photo") &&
    d(4,17)>.81*scale && d(4,12)>.48*scale && d(0,4)>.75*scale;
  if (profile && gap<.32 && d(8,9)>.47*scale && d(5,8)>.33*scale) return pinch;
  if (profile && gap>=.32 && gap<.94 && d(8,9)>.44*scale && d(0,8)>.95*scale) return "ready";
  // A sideways pinch folds the index toward the wrist, but both tips stay outside the palm.
  const outside=d(4,9)>.74*scale && d(8,9)>.72*scale &&
    d(5,8)>.54*scale && d(4,5)>.56*scale;
  if (outside && tail===0 && d(0,4)<1.6*scale && d(0,8)>1.02*scale) {
    if (gap<.31) return pinch;
    if (gap<1.22 && d(0,4)>1.02*scale) return "ready";
  }
  // Compare to the wrist so turning the hand doesn't turn a heart into a pinch.
  const thumbReach = (d(0,4)-d(0,6))/scale;
  const crossed = d(2,6)<.39*scale && length<.8*scale && d(5,8)>.82*scale;
  if (gap<.63 && (crossed || (tail===0 && thumbReach>.26 && d(4,6)>.34*scale))) {
    if (d(0,8)>1.13*scale && (index || previous==="heart")) return "heart";
    return "neutral";
  }
  if (!index && tail===0 && d(4,5)>.54*scale && d(0,4)>1.3*scale && d(0,4)>d(0,8)+.12*scale) {
    return gap<.6 && d(0,8)>1.14*scale && d(4,6)>.23*scale ? "heart" : "neutral";
  }
  const pinchLimit = previous==="photo" ? .34 : .26;
  // In a fist the fingertips can overlap, but the index is curled back towards the palm.
  const pinching=index || tail>=2 || (d(0,8)>1.28*scale && d(0,8)>d(0,6)+.06*scale);
  if (gap<pinchLimit && pinching && d(0,8)>1.05*scale && d(0,8)<2*scale && (d(4,6)>.29*scale || d(0,8)>d(0,6))) return pinch;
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
  if (!index && tail===0 && !outside && d(0,4)<1.4*scale && d(0,8)<1.36*scale) return "tree";
  return "neutral";
}

export function gestureLatch(onGesture) {
  let candidate, since=0, latched="neutral";
  let lastTime=0, photoLocked=false, releaseStart, lastPhoto=-Infinity, lastHeart=-Infinity;
  const recent=[];
  return (state, now, gap, tipGap) => {
    // Re-arm only after a real release, even if tracking flickers during a pinch.
    if (now-lastTime>450) {
      recent.length=0;
      releaseStart=undefined;
      candidate=undefined;
    }
    lastTime=now;
    // Withdrawing a finger heart briefly brings both tips together.
    if (state==="heart" && latched==="heart") lastHeart=now;
    if (now-lastHeart<420 && (state==="photo" || state==="ready")) return latched;
    const released=gap>.38 && (tipGap===undefined || tipGap>.28);
    if (photoLocked && (released || (gap===undefined && state==="neutral"))) {
      releaseStart??=now;
      if (now-releaseStart>=65) {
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
    if (!quickPinch && votes.length<3) {
      if (!recent.some(frame=>frame.state===candidate)) candidate=undefined;
      return latched;
    }
    if (state==="photo" && !quickPinch && recent.slice(-3).some(frame=>frame.state==="ready")) return latched;
    if (state!==candidate) {
      candidate=state;
      since=votes[0].now;
    }
    // An occluded pinky can briefly reappear while the other three fingers stay up.
    if (state==="scatter" && recent.some(frame=>frame.state==="gift")) return latched;
    const delay=state==="ready" ? 0 : state==="missing" ? 300 :
      state==="neutral" ? (latched==="heart" ? 650 : 165) :
      state==="gift" ? 235 : state==="photo" ? 215 : state==="tree" ? 225 : 185;
    if (state!==latched && (quickPinch || now-since>=delay)) {
      if (state==="photo" && (photoLocked || now-lastPhoto<360)) return latched;
      latched=state;
      if (state==="heart") lastHeart=now;
      if (state==="missing") photoLocked=false;
      if (state==="photo") {
        photoLocked=true;
        lastPhoto=now;
      }
      if (state!=="neutral" && state!=="missing" && state!=="ready") onGesture(state);
    }
    return latched;
  };
}
