const distance = (a, b, ratio) => Math.hypot((a.x-b.x)*ratio,a.y-b.y);

// Use the rigid part of the hand. Depth compensates for a tilted palm, without using fingertip spread.
export function palmSize(hand,ratio) {
  const wrist=hand[0];
  const length=i=>Math.hypot(distance(wrist,hand[i],ratio),((hand[i].z??0)-(wrist.z??0))*ratio);
  return Math.hypot(length(5),length(9),length(13))/(Math.sqrt(3)*Math.max(1,ratio));
}

export function classify(hand, ratio, previous, canOpenGift=false) {
  const d = (a,b) => distance(hand[a],hand[b],ratio);
  const width=d(5,17), length=d(0,9);
  const scale = Math.max(length,width,.001);
  const extension = base => d(0,base+3) > d(0,base+1) + .20*scale &&
    d(base+1,base+3) > .57*(d(base+1,base+2)+d(base+2,base+3));
  const index = extension(5);
  const middle=extension(9), ring=extension(13), pinky=extension(17);
  const tail=Number(middle)+Number(ring)+Number(pinky);
  const gap = d(4,8)/scale;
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
  const pinchLimit = previous==="photo" ? .39 : .26;
  if (gap<pinchLimit && d(0,8)>1.05*scale && d(0,8)<2*scale && (d(4,6)>.29*scale || d(0,8)>d(0,6))) return "photo";
  // In a side-on pinch the detector can swap the index and middle fingertips.
  if (canOpenGift && index && tail===0 && gap>.64 && d(0,12)<1.27*scale &&
      d(8,12)>.53*scale && d(0,8)>1.4*scale) return "unbox";
  if (index && middle && !ring && !pinky && gap>.44 && d(8,12)>.36*scale && d(12,16)>.43*scale) return "close";
  // A side-on pinch can look like an open hand as the fingertips separate.
  if (index && width<.45*scale && d(12,20)<.61*scale) return "neutral";
  // A tucked pinky can be tracked on top of an extended finger in a small camera feed.
  if (index && middle && ring && gap>.44) {
    const gap12=d(8,12);
    const crowdedTips=gap12>(previous==="gift" ? .74 : .86)*scale &&
      d(12,20)<1.45*gap12 && d(4,5)<1.12*scale && width>.65*scale;
    if (!pinky || crowdedTips) return "gift";
  }
  if (index && tail>=2 && gap>.44) return "scatter";
  if (!index && tail===0) return "tree";
  return "neutral";
}

export function gestureLatch(onGesture) {
  let candidate="missing", since=0, latched="neutral";
  let last, penultimate, lastTime=0;
  return (state, now) => {
    // Require two matching frames out of three. Never bridge a stalled camera.
    if (now-lastTime>300) {
      last=penultimate=undefined;
      candidate="missing";
      since=now;
    }
    const matched=state===last || state===penultimate;
    penultimate=last;
    last=state;
    lastTime=now;
    if (!matched) return candidate;
    if (state!==candidate) {
      candidate=state;
      since=now;
    }
    const delay=state==="close" || state==="missing" ? 410 : state==="gift" ? 320 : state==="unbox" ? 240 : state==="heart" ? 200 : state==="photo" ? 85 : 145;
    if (state!==latched && now-since>=delay) {
      latched=state;
      if (state!=="neutral" && state!=="missing") onGesture(state);
    }
    return candidate;
  };
}
