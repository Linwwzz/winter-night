const distance = (a, b, ratio) => Math.hypot((a.x-b.x)*ratio,a.y-b.y);

export function classify(hand, ratio, previous) {
  const d = (a,b) => distance(hand[a],hand[b],ratio);
  const scale = Math.max(d(0,9),d(5,17),.001);
  const extension = base => d(0,base+3) > d(0,base+1) + .20*scale &&
    d(base+1,base+3) > .57*(d(base+1,base+2)+d(base+2,base+3));
  const index = extension(5);
  const middle=extension(9), ring=extension(13), pinky=extension(17);
  const tail=Number(middle)+Number(ring)+Number(pinky);
  const gap = d(4,8)/scale;
  const thumbAboveIndexJoint = (hand[6].y-hand[4].y)/scale;
  const fingerHeart = tail===0 && gap<.63 && thumbAboveIndexJoint>.25 &&
    d(0,8)>1.13*scale && (index || previous==="heart");
  if (fingerHeart) return "heart";
  if (tail===0 && thumbAboveIndexJoint>.25 && d(0,4)>1.0*scale) return "neutral";
  const pinchLimit = previous==="photo" ? .39 : .26;
  if (gap<pinchLimit && d(0,8)>1.05*scale) return "photo";
  if (index && middle && !ring && !pinky && gap>.44 && d(8,12)>.36*scale) return "close";
  // A tucked pinky can be tracked on top of an extended finger in a small camera feed.
  if (index && middle && ring && gap>.44) {
    const crowdedTips=d(8,12)>scale && d(12,20)<1.25*d(8,12) && d(4,5)<scale;
    if (!pinky || crowdedTips) return "wreath";
  }
  if (index && tail>=2 && gap>.44) return "scatter";
  if (!index && tail===0) return "tree";
  return "neutral";
}

export function gestureLatch(onGesture) {
  let candidate="missing", since=0, latched="neutral";
  return (state, now) => {
    if (state!==candidate) {
      candidate=state;
      since=now;
      return;
    }
    const delay=state==="close" || state==="wreath" ? 350 : state==="photo" ? 95 : state==="heart" ? 230 : 150;
    if (state===latched || state==="missing" || now-since<delay) return;
    latched=state;
    if (state!=="neutral") onGesture(state);
  };
}
