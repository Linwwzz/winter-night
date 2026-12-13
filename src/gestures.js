const distance = (a, b, ratio) => Math.hypot((a.x-b.x)*ratio,a.y-b.y);

// Use the rigid part of the hand. Depth compensates for a tilted palm, without using fingertip spread.
export function palmSize(hand,ratio) {
  const wrist=hand[0];
  const length=i=>Math.hypot(distance(wrist,hand[i],ratio),((hand[i].z??0)-(wrist.z??0))*ratio);
  return Math.hypot(length(5),length(9),length(13))/(Math.sqrt(3)*Math.max(1,ratio));
}

export function pinchGap(hand,ratio) {
  return distance(hand[4],hand[8],ratio)/Math.max(distance(hand[0],hand[9],ratio),distance(hand[5],hand[17],ratio),.001);
}

export function classify(hand, ratio, previous, canOpenGift=false, gap=pinchGap(hand,ratio)) {
  const d = (a,b) => distance(hand[a],hand[b],ratio);
  const width=d(5,17), length=d(0,9);
  const scale = Math.max(length,width,.001);
  const extension = base => d(0,base+3) > d(0,base+1) + .20*scale &&
    d(base+1,base+3) > .57*(d(base+1,base+2)+d(base+2,base+3));
  const index = extension(5);
  const middle=extension(9), ring=extension(13), pinky=extension(17);
  const tail=Number(middle)+Number(ring)+Number(pinky);
  // A finger heart opens beyond the crossing. A pinch narrows towards the tips.
  if (tail===0 && gap>.23 && gap<.66 && d(3,7)<(gap-.10)*scale &&
      d(0,4)>1.14*scale && d(0,8)>1.09*scale) return "heart";
  // A tucked thumb beside the middle finger distinguishes pointing from an open pinch.
  if (canOpenGift && index && tail===0 && gap>.64 && d(0,12)<1.27*scale &&
      d(8,12)>.53*scale && d(0,8)>1.4*scale &&
      (d(4,12)<.58*scale || d(4,9)<.68*scale)) return "unbox";
  // In profile, bent fingertips can project closer to the wrist than their knuckles.
  // Check the thumb against the folded fingers instead of requiring a straight index.
  const profile=tail===0 && width<.8*scale && d(4,9)>.65*scale &&
    (d(0,4)<1.10*scale || previous==="ready" || previous==="photo") &&
    d(4,17)>.81*scale && d(4,12)>.48*scale && d(0,4)>.75*scale;
  if (profile && gap<.32 && d(8,9)>.47*scale && d(5,8)>.33*scale) return "photo";
  if (profile && gap>=.32 && gap<.94 && d(8,9)>.44*scale && d(0,8)>.95*scale) return "ready";
  // A sideways pinch folds the index toward the wrist, but both tips stay outside the palm.
  const outside=d(4,9)>.74*scale && d(8,9)>.72*scale &&
    d(5,8)>.54*scale && d(4,5)>.56*scale;
  if (outside && tail===0 && d(0,4)<1.6*scale && d(0,8)>1.02*scale) {
    if (gap<.31) return "photo";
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
  if (gap<pinchLimit && pinching && d(0,8)>1.05*scale && d(0,8)<2*scale && (d(4,6)>.29*scale || d(0,8)>d(0,6))) return "photo";
  if (index && middle && !ring && !pinky && gap>.44 && d(8,12)>.36*scale && d(12,16)>.43*scale) return "close";
  // A side-on pinch can look like an open hand as the fingertips separate.
  if (index && width<.45*scale && d(12,20)<.61*scale) return "neutral";
  // A tucked pinky can be tracked on top of an extended finger in a small camera feed.
  if (index && middle && ring && gap>.44) {
    const gap12=d(8,12);
    const crowdedTips=gap12>(previous==="gift" ? .74 : .86)*scale &&
      d(12,20)<1.45*gap12 && d(4,5)<1.12*scale && width>.65*scale;
    if ((!pinky || crowdedTips) && gap<1.47 && d(4,5)<1.18*scale) return "gift";
  }
  if (index && tail>=2 && gap>.44) return "scatter";
  if (!index && tail===0 && !outside && d(0,4)<1.4*scale && d(0,8)<1.36*scale) return "tree";
  return "neutral";
}

export function gestureLatch(onGesture) {
  let candidate="missing", since=0, latched="neutral";
  let lastTime=0, photoLocked=false, releaseStart, lastPhoto=-Infinity, lastHeart=-Infinity;
  const recent=[];
  return (state, now, gap) => {
    // Re-arm only after a real release, even if tracking flickers during a pinch.
    if (now-lastTime>300) {
      recent.length=0;
      releaseStart=undefined;
      candidate="missing";
      since=now;
    }
    lastTime=now;
    // Withdrawing a finger heart briefly brings both tips together.
    if (state==="heart" && latched==="heart") lastHeart=now;
    if (now-lastHeart<420 && (state==="photo" || state==="ready")) return latched;
    if (photoLocked && (gap>.38 || (gap===undefined && state==="neutral"))) {
      releaseStart??=now;
      if (now-releaseStart>=65) {
        photoLocked=false;
        if (latched==="photo") latched="ready";
        recent.length=0;
      }
    } else releaseStart=undefined;
    // After a deliberate opening, catch short pinches before the slower pose filter.
    const quickPinch=state==="photo" && latched==="ready" && recent[recent.length-1]==="photo";
    recent.push(state);
    if (recent.length>4) recent.shift();
    if (!quickPinch && recent.filter(s=>s===state).length<3) {
      if (!recent.includes(candidate)) candidate="missing";
      return latched;
    }
    if (state!==candidate) {
      candidate=state;
      since=now;
    }
    const delay=state==="ready" ? 0 : state==="missing" || state==="close" ? 300 : state==="gift" ? 240 :
      state==="photo" ? 120 : state==="neutral" ? 100 :
      latched==="photo" ? 300 : state==="tree" ? 190 : 145;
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
