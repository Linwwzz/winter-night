// Learn only scale-free, stable measurements. Camera coordinates stay in memory.
const limit=(x,cap)=>Math.max(-cap,Math.min(cap,x));
export function coach() {
  const key="winter-style-17";
  let stats={},last,trace,previous,stable=0,lastSave=0;
  try {stats=JSON.parse(localStorage.getItem(key)) || {};} catch {}
  return {
    get learned(){return Object.values(stats).some(s=>Object.keys(s).length);},
    clear(){stats={};last=trace=null;try{localStorage.removeItem(key);}catch{}},
    adapt(hand,ratio,now,side) {
      const p=hand.points;
      const d=(a,b)=>Math.hypot((p[a].x-p[b].x)*ratio,p[a].y-p[b].y);
      const span=Math.max(.001,d(0,9),d(5,17));
      // The detector sees the raw (unmirrored) camera. Retain the last
      // reliable side through a short edge-on turn.
      if(last && now-last.now<230 && Math.hypot(hand.palm.x-last.x,hand.palm.y-last.y)<.16) side=last.side;
      side=side || (p[5].x<p[17].x ? "a" : "b");
      const dt=last ? now-last.now : 0;
      if(!last || last.side!==side || dt>240) {stable=0;trace=null;}
      last={...hand.palm,now,side};
      const learned=stats[side]??={};
      hand.style={};
      for(const k of ["tip","fist","heart","pinch"]) hand.style[k]=limit(Number(learned[k])||0,k==="tip"?.09:.032);
      hand.learn=pose=>{
        const type=hand.pointing ? "tip" : pose===hand.raw ? pose : "";
        if(previous!==type){previous=type;stable=0;}
        if(++stable<5 || hand.advice || hand.light<38 || span<.095) return;
        const update=(k,value,cap=.032)=>{
          const delta=limit(value,cap);
          learned[k]=hand.style[k]+.12*(delta-hand.style[k]);
        };
        if(type==="tip") update("tip",(d(5,8)/span-.93)*.32,.09);
        else if(type==="tree") update("fist",(d(0,8)/span-.94)*.18);
        else if(type==="heart") update("heart",(d(4,8)/span-.4)*.15);
        else if(type==="photo" && hand.tipGap<.27) update("pinch",(d(4,8)/span-.14)*.22);
        else return;
        if(now-lastSave>2800 || stable===6) {
          try{localStorage.setItem(key,JSON.stringify(stats));}catch{}
          lastSave=now;
          return true;
        }
      };
    },
    tip(hand,now) {
      const p=hand.points[8];
      if(!hand.pointing) {trace=null;return p;}
      const prev=trace,dt=prev ? now-prev.time : 0;
      trace={...p,time:now,vx:0,vy:0};
      if(!prev || dt<=0 || dt>140) return p;
      const dx=p.x-prev.x,dy=p.y-prev.y,s=Math.hypot(dx,dy);
      if(s>.105) return p;
      trace.vx=dx/dt;trace.vy=dy/dt;
      const factor=s<.006 ? -.50 : (dx*prev.vx+dy*prev.vy>0 ? Math.min(17/dt,.42) : 0);
      return {x:p.x+limit(dx*factor,.014),y:p.y+limit(dy*factor,.014)};
    }
  };
}

const lessons=[
  ["scatter","palm","张开手掌","五指分开，掌心朝向镜头"],
  ["tree","fist","握拳","四指收拢，拇指放在外侧"],
  ["gift","three","三指","只伸出食指、中指和无名指"],
  ["point","index","指向照片","只伸食指，拇指贴近中指"],
  ["photo","pinch","捏合","拇指和食指指尖轻触，留出指圈"],
  ["heart","heart","指尖比心","拇指与食指交叉，其余三指收拢"],
  ["close","v","剪刀手","食指和中指分成 V 形"]
];
export function practice(panel,start,next,camera){
  let index=0,since,last,count=0,passed=false;
  const meter=panel.querySelector("progress"),message=panel.querySelector("p");
  function show(i) {
    index=i%lessons.length;
    const [,icon,title,help]=lessons[index];
    panel.querySelector("use").setAttribute("href","#hand-"+icon);
    panel.querySelector("small").textContent="手势练习　"+(index+1)+" / "+lessons.length;
    panel.querySelector("strong").textContent=title;
    message.textContent=help;
    next.textContent="换一个";meter.value=0;since=last=undefined;count=0;passed=false;
  }
  next.onclick=()=>show(index+1);
  start.onclick=()=>{
    if(location.protocol==="file:" || !window.isSecureContext) message.textContent="请使用摄像头预览或 HTTPS 地址练习";
    else camera.click();
  };
  return {reset:()=>show(0),
    get feedback(){
      const goal=lessons[index][2];
      return {hint:passed ? "已通过 · "+goal : "练习 · "+goal,confirmed:passed,progress:meter.value};
    },
    frame(hand,active) {
    start.hidden=active;
    if(passed) return;
    const [goal,,,help]=lessons[index],s=hand?.support;
    const now=hand?.now ?? performance.now();
    const match=s && (goal==="point" ? s.pointing : s.raw===goal);
    if(last!==undefined && now-last>150) {count=0;since=undefined;meter.value=0;}
    if(!match) {
      if(active && count && !hand?.pair && (!s || s.raw==="neutral")) return;
      count=0;since=undefined;meter.value=0;
      message.textContent=hand?.pair ? "请先只伸一只手" : !active ? "开启手势后跟着图示练习" :
        !s ? "请将手掌完整放入画面" : goal==="photo" && s.raw==="heart" ? "请让指尖轻碰，不要交叉" :
        goal==="photo" && s.tipGap>.32 ? "让拇指和食指的指尖碰在一起" :
        goal==="photo" && s.raw==="tree" ? "两指捏出圆圈，离开掌心" :
        goal==="tree" && s.pointing ? "食指也要收进掌心" : help;
      return;
    }
    // Use the same confirmation as the scene. A pinch should be complete
    // when the page turns, without requiring a second hold to pass practice.
    since??=now;
    last=now;
    const held=now-since;
    passed=++count>=2 && (goal==="point" ? held>=180 : hand.pose===goal);
    meter.value=passed ? 1 : Math.min(.92,count/3,(held+40)/(goal==="photo" ? 170 : 250));
    message.textContent=passed ? "识别成功 · "+lessons[index][2] : "动作正确，请保持";
    if(passed) next.textContent=index===lessons.length-1?"重新练习":"下一项";
  }};
}
