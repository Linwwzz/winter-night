import {effect} from "./fx.js";
import thumbnails from "./thumbs.js";
import {palettes} from "./palette.js";
import {bindEditor} from "./album.js";
import {bindActivities} from "./activities.js";
import {createParticles} from "./particles.js";
import {bindCamera} from "./camera.js";
import {bindMusic} from "./music.js";
import {bindLetter,recordStory} from "./letter.js";

// The page bundle (including all photo previews) has arrived. Free the connection for the hand model.
window.winterHand?.postMessage({type:"start"});

const $=id=>document.getElementById(id);
const page=document.querySelector(".page");
const field=$("field");
const album=$("album");
const card=$("photo-card");
const photo=$("photo");
const orbs=$("heart-photos");
const nextButton=$("next-photo");
const guide=$("gestures");
const guideButton=$("gesture-toggle");
const musicPosition=bindMusic($("music"));
const menu=$("play-menu"),menuButton=$("play-toggle");
const compact=matchMedia("(max-width:820px),(max-height:530px)");
const tools=[document.querySelector(".choose"),guideButton,$("music")];
function toggleMenu(open) {
  menu.hidden=!open;
  updateMenuLabel();
}
function placeTools() {
  toggleMenu(false);
  if (compact.matches) menu.append(...tools);
  else menuButton.before(...tools);
}
compact.addEventListener("change",placeTools);
placeTools();
menuButton.onclick=()=>{
  if (!guide.hidden) {
    toggleGuide(false);
    if (!$("lesson").hidden) $("end-lesson").click();
    return;
  }
  if (menu.hidden) stopDemo();
  toggleMenu(menu.hidden);
};
menu.addEventListener("click",e=>{
  if (e.target.closest("button")) toggleMenu(false);
});
document.addEventListener("pointerdown",e=>{
  if (!menu.hidden && !menu.contains(e.target) && !menuButton.contains(e.target)) toggleMenu(false);
  if (!guide.hidden && compact.matches && e.target.closest(".scene") && $("lesson").hidden) toggleGuide(false);
});
function updateMenuLabel() {
  const close=compact.matches && !guide.hidden;
  menuButton.querySelector("span").textContent=close ? "收起" : "玩法";
  menuButton.setAttribute("aria-controls",close ? "gestures" : "play-menu");
  menuButton.setAttribute("aria-expanded",String(close || !menu.hidden));
}
function toggleGuide(open) {
  if (open) toggleMenu(false);
  guide.hidden=!open;
  updateMenuLabel();
  guideButton.setAttribute("aria-expanded",String(!guide.hidden));
}
guideButton.addEventListener("click",()=>toggleGuide(guide.hidden));
if (location.protocol==="file:") $("guide-note").textContent="双击夜空放烟花，长按树顶星星点灯";
const photoAssets=[
  {src:"./assets/fir.webp",preview:thumbnails.fir,title:"星星树"},
  {src:"./assets/snowman.webp",preview:thumbnails.snowman,title:"雪人来信"},
  {src:"./assets/duck.webp",preview:thumbnails.duck,title:"雪地小鸭"},
  {src:"./assets/penguin.webp",preview:thumbnails.penguin,title:"冬日企鹅"},
  {src:"./assets/cabin.webp",preview:thumbnails.cabin,title:"雪夜木屋"},
  {src:"./assets/ribbon.webp",preview:thumbnails.ribbon,title:"丝带礼物"},
  {src:"./assets/lantern.webp",preview:thumbnails.lantern,title:"林间灯火"},
  {src:"./assets/cocoa.webp",preview:thumbnails.cocoa,title:"窗边热可可"}
];
const names={text:"发光粒子文字",gift:"红色粒子圣诞礼盒与绿色蝴蝶结",tree:"由发光粒子组成的圣诞树",scatter:"散开的发光粒子",heart:"由发光粒子组成的爱心"};
let messageTimer;
function showStatus(text) {
  clearTimeout(messageTimer);
  $("status").textContent=text;
  if (text) messageTimer=setTimeout(()=>$("status").textContent="",5200);
}
const fullscreen=$("fullscreen");
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    showStatus("当前窗口无法切换全屏，请在浏览器中打开网页重试。");
  }
}
fullscreen.addEventListener("click",toggleFullscreen);
document.addEventListener("fullscreenchange",()=>{
  const active=!!document.fullscreenElement;
  fullscreen.querySelector("span").textContent=active ? "退出全屏" : "全屏显示";
  fullscreen.querySelector("use").setAttribute("href",active ? "#shrink-icon" : "#expand-icon");
  fullscreen.title=active ? "退出全屏（Esc）" : "全屏显示";
});

let photos=photoAssets, library=photoAssets, photoIndex=-1, particles;
let story,recording,hideTimer,play;
const keepsake=$("keepsake");
function clearFinale() {
  if (!keepsake.hidden) {
    keepsake.hidden=true;
    keepsake.removeAttribute("src");
    delete page.dataset.ending;
  }
  particles?.magic.orb(false);
}
let selectedOrb, flight, turn, frameId, pendingIndex, swipe;
// Keep the full particle show on desktop, including embedded browser windows.
const reduced=matchMedia("(prefers-reduced-motion: reduce) and (pointer: coarse) and (hover: none)");

function updateHeartPhotos() {
  orbs.replaceChildren(...Array.from({length:Math.min(21,photos.length)},(_,i)=>{
    const button=document.createElement("button");
    button.setAttribute("aria-label",`查看照片 ${i+1}`);
    const img=new Image();
    img.alt="";
    img.src=photos[i].thumb || photos[i].preview?.data || photos[i].src;
    button.append(img);
    const item=photos[i];
    if (item.preview) button.addEventListener("pointerdown",()=>prepareSample(item,"high"),{once:true});
    button.onclick=()=>{
      stopDemo();
      showNextPhoto(i);
    };
    return button;
  }));
  particles?.resize();
}

updateHeartPhotos();
try {
  particles=createParticles(field,reduced,musicPosition,action=>{
    stopDemo();
    if (action==="drawHeart") {
      chooseMode("heart");
      particles.meteors();
    }
  });
} catch (error) {
  document.getElementById("arrival")?.remove();
  delete page.dataset.opening;
  field.innerHTML='<p class="fallback">此浏览器暂时无法绘制粒子。<br>请用启用 WebGL 的浏览器打开。</p>';
  document.querySelectorAll(".segments button").forEach(button=>button.disabled=true);
  console.error(error);
}

function chooseMode(mode,keepPlay=false) {
  if (!keepPlay) play?.exit(false);
  clearFinale();
  closeAlbum();
  particles?.globe(false);
  delete page.dataset.planet;
  field.setAttribute("aria-label",names[mode]);
  if (!particles || page.dataset.mode===mode) return;
  page.dataset.mode=mode;
  document.querySelectorAll(".segments button").forEach(button=>{
    button.setAttribute("aria-pressed",String(button.dataset.mode===mode));
  });
  particles.mode(mode);
}

const preferences=$("preferences"),wordInput=$("particle-text");
let words="圣诞快乐";
const settingsKeys=["sky","trail","lens","fps","eco","fx"];
try {
  if (!/(?:^#|&)(?:wish|parcel)=/.test(location.hash) && !document.querySelector('meta[name="winter-wish"]').content)
    words=localStorage.getItem("winter-words")?.slice(0,16) || words;
} catch {}
function save(key,value) {
  try { localStorage.setItem("winter-"+key,value); } catch {}
}
for (const [id,[name,primary,leaf,star]] of Object.entries(palettes)) {
  const label=document.createElement("label");
  const input=document.createElement("input");
  input.type="radio";
  input.name="theme";
  input.value=id;
  input.checked=id==="classic";
  label.style.cssText="--ruby:"+primary+";--leaf:"+leaf+";--star:"+star;
  label.append(input,name);
  $("themes").append(label);
}
let applyCardTheme;
for (const group of [$("themes"),$("quality")]) {
  const inputs=Array.from(group.querySelectorAll("input"));
  const key=inputs[0].name;
  let selected;
  try { selected=inputs.find(i=>i.value===localStorage.getItem("winter-"+key)); } catch {}
  if (key==="theme") {
    const present=document.querySelector('meta[name="winter-theme"]')?.content;
    selected=inputs.find(i=>i.value===present) || selected;
  }
  function apply(input) {
    input.checked=true;
    const name=input.value;
    if (key==="theme") {
      const [,primary,leaf,star]=palettes[name];
      const style=document.documentElement.style;
      style.setProperty("--accent",star);
      style.setProperty("--mist",name==="classic" ? "#00000000" : leaf+"38");
      style.setProperty("--rose",name==="classic" ? "#00000000" : primary+"48");
      page.dataset.theme=name;
    }
    if (particles) {
      particles.options[key]=name;
      if (key==="quality") particles.resize(true);
    }
  }
  if (key==="theme") applyCardTheme=value=>{
    const input=inputs.find(i=>i.value===value);
    if (input) apply(input);
  };
  apply(selected || inputs.find(i=>i.checked));
  group.onchange=e=>{apply(e.target);save(key,e.target.value);};
}
for (const key of settingsKeys) {
  const control=$(key+"-switch");
  const initial=!["eco","fps"].includes(key);
  control.checked=initial;
  try {
    const value=localStorage.getItem("winter-"+key);
    if(value!==null) control.checked=value==="on";
    else if(key==="fx") control.checked=localStorage.getItem("winter-music")!=="off";
  } catch {}
  const apply=()=>{
    if(!particles) return;
    particles.options[key]=control.checked;
    if(key==="fps") $("fps").hidden=!control.checked;
    if(key==="eco") particles.resize(true);
  };
  apply();
  control.onchange=()=>{apply();save(key,control.checked?"on":"off");};
}
const tiltSwitch=$("tilt-switch");
if(window.DeviceOrientationEvent && navigator.maxTouchPoints && particles) {
  $("tilt-row").hidden=false;
  let baseline;
  function tiltPhone({beta,gamma}) {
    if(beta==null || gamma==null || reduced.matches) return;
    baseline??={beta,gamma};
    const angle=(screen.orientation?.angle || 0)*Math.PI/180;
    const dx=(gamma-baseline.gamma)/24,dy=(baseline.beta-beta)/24;
    particles.options.tiltX=Math.min(1,Math.max(-1,dx*Math.cos(angle)-dy*Math.sin(angle)));
    particles.options.tiltY=Math.min(1,Math.max(-1,dy*Math.cos(angle)+dx*Math.sin(angle)));
  }
  tiltSwitch.onchange=async()=>{
    removeEventListener("deviceorientation",tiltPhone);
    baseline=null;
    particles.options.tiltX=particles.options.tiltY=0;
    if(!tiltSwitch.checked) return;
    try{
      if(DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission()!=="granted") throw new Error();
      if(tiltSwitch.checked) addEventListener("deviceorientation",tiltPhone);
    } catch {tiltSwitch.checked=false;showStatus("请在浏览器设置中允许方向传感器");}
  };
}
$("settings").onclick=()=>{
  stopDemo();
  toggleGuide(false);
  if (!$("lesson").hidden) $("end-lesson").click();
  wordInput.value=words;
  preferences.showModal();
  preferences.scrollTop=0;
};
$("close-settings").onclick=()=>preferences.close();
$("more-gestures").onclick=()=>{
  stopDemo();
  $("tricks").showModal();
};
$("close-tricks").onclick=()=>$("tricks").close();
function lightWords() {
  particles.write(words);
  names.text="粒子文字 · "+words;
  chooseMode("text");
  field.setAttribute("aria-label",names.text);
}
$("word-form").onsubmit=e=>{
  e.preventDefault();
  words=wordInput.value.trim() || "圣诞快乐";
  save("words",words);
  preferences.close();
  lightWords();
};
$("watch-opening").onclick=()=>{
  preferences.close();
  startOpening();
};
if (!particles) $("settings").disabled=true;

function unwrap() {
  if (particles.openingGift) return;
  particles.openGift();
  if (particles.openingGift && !reduced.matches) play.enter("parcels");
}
const canOpenGift=()=>!play?.active && page.dataset.mode==="gift" && page.dataset.album!=="open" && !document.querySelector("dialog[open]");
document.querySelectorAll(".segments button").forEach(button=>{
  button.addEventListener("click",()=>{
    stopDemo();
    if (button.dataset.mode==="gift" && canOpenGift()) unwrap();
    else chooseMode(button.dataset.mode);
  });
});

function selectOrb(orb) {
  selectedOrb?.removeAttribute("data-picked");
  selectedOrb=orb;
  selectedOrb?.setAttribute("data-picked","");
}

function smooth(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}

// Uploaded images may finish loading after the flight has started.
function measureFrame() {
  if (!flight) return;
  album.removeAttribute("data-flight");
  flight.full=album.getBoundingClientRect();
  flight.image=photo.getBoundingClientRect();
  album.setAttribute("data-flight","");
}
photo.addEventListener("load",()=>{
  measureFrame();
  if (flight?.open && !album.hasAttribute("data-grains") && flight.progress<.23)
    particles?.lightPhoto.play(photo,flight.image,flight.source);
});
addEventListener("resize",measureFrame);

// Before the first 3D frame the orbs have no screen position yet.
function photoBounds(orb) {
  return play?.bounds(photoIndex) || (orbs.hidden || !orb ? nextButton : orb).getBoundingClientRect();
}

// Keep the image undistorted as the circular crop opens into a full-size frame.
function flyPhoto(open,source) {
  cancelAnimationFrame(frameId);
  const start=open ? 0 : (flight?.progress ?? 1);
  let previous=performance.now();
  flight={open,progress:start,source};
  measureFrame();
  const sample=open ? selectedOrb?.firstElementChild : photo;
  particles?.lightPhoto.play(sample?.naturalWidth ? sample : photo,flight.image,open ? source : ()=>photoBounds(selectedOrb),!open);
  function draw(now) {
    // Image decoding or a slow first frame must not skip the visible round stage.
    const dt=open && !photo.complete ? 0 : Math.max(0,Math.min(50,now-previous));
    previous=now;
    const t=Math.min(1,Math.max(0,flight.progress+dt/(open ? 360 : -430)));
    if (t===(open ? 1 : 0)) {
      flight=undefined;
      album.removeAttribute("data-flight");
      album.hidden=!open;
      if (!open) {
        selectOrb(null);
        delete page.dataset.album;
        orbs.inert=false;
      }
      return;
    }
    // On the way back the destination keeps moving with the particles and palm.
    const orb=open ? source : photoBounds(selectedOrb);
    const {full}=flight;
    flight.progress=t;
    // Keep zooming through the handoff from the moving orb to the opening frame.
    const travel=smooth(t/.71), shape=smooth((t-.42)/.54);
    const diameter=Math.min(orb.width,orb.height);
    const square=Math.min(full.width,full.height);
    // Render at the final resolution. Only the crop changes for non-square photos.
    const growth=smooth(t*(1.25-.25*t));
    const zoom=growth+(diameter/square)*(1-growth);
    const width=square+(full.width-square)*shape;
    const height=square+(full.height-square)*shape;
    const dx=(orb.left+orb.width/2-full.left-full.width/2)*(1-travel);
    const dy=(orb.top+orb.height/2-full.top-full.height/2)*(1-travel);
    const lift=reduced.matches ? 0 : Math.sin(Math.PI*travel);
    const style=album.style;
    style.setProperty("--flight-x",dx+"px");
    style.setProperty("--flight-y",dy-Math.min(40,square*.09)*lift+"px");
    style.setProperty("--flight-w",width+"px");
    style.setProperty("--flight-h",height+"px");
    style.setProperty("--round",square*(1-shape)*.5+"px");
    style.setProperty("--zoom",zoom);
    style.setProperty("--orb-light",1-shape);
    style.setProperty("--details",smooth((t-.75)/.23));
    frameId=requestAnimationFrame(draw);
  }
  draw(previous);
}

function stopTurn() {
  pendingIndex=undefined;
  swipe=null;
  if (!turn && !card.style.transform) return "none";
  const angle=getComputedStyle(card).transform;
  if (turn) {
    turn.onfinish=null;
    turn.cancel();
    turn=undefined;
  }
  card.style.transform="";
  return angle;
}

function tilt(degrees) {
  return `perspective(1150px) rotateY(${degrees}deg) scale(${1-Math.abs(degrees)*.0013})`;
}

function straighten(angle) {
  if (angle==="none") return;
  turn=card.animate([{transform:angle},{transform:tilt(0)}],{duration:175,easing:"cubic-bezier(.17,.7,.35,1)"});
  turn.onfinish=()=>turn=undefined;
}

// Use the embedded small photo while the original arrives. Tell the browser its
// final display size before the flight so decoding cannot resize the gold frame.
function prepareSample(item,priority) {
  if (!item.preview || item.src.startsWith("data:")) return;
  if (item.loading) {
    if (priority==="high" && item.image.fetchPriority!==priority) item.image.fetchPriority=priority;
    return item.loading;
  }
  const image=item.image=new Image();
  image.decoding="async";
  image.fetchPriority=priority;
  // Let the browser pick the smaller full-size file when supported.
  const picture=document.createElement("picture"),source=document.createElement("source");
  source.type="image/avif";
  source.srcset=item.src.replace(/\.webp$/, ".avif");
  picture.append(source,image);
  image.src=item.src;
  return item.loading=image.decode().catch(error=>{
    if (!image.currentSrc.endsWith(".avif")) throw error;
    source.remove();
    return image.decode();
  }).then(()=>image.currentSrc,()=>{
    item.loading=item.image=undefined;
  });
}
function prefetchSample(item) {
  if (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType)) return;
  prepareSample(item,"low");
}
function displayPhoto(item,index) {
  const small=item.preview;
  if (!small || item.src.startsWith("data:")) {
    photo.removeAttribute("srcset");
    photo.removeAttribute("sizes");
    photo.src=item.src;
    return;
  }
  const albumItems=photos;
  photo.sizes=small.w+"px";
  photo.srcset=small.data+" "+small.width+"w";
  photo.src=small.data;
  prepareSample(item,"high").then(src=>{
    if (photoIndex!==index || photos!==albumItems || album.hidden) return;
    if (src) {
      photo.srcset=src+" "+small.w+"w";
      photo.src=src;
    }
    for (const delta of [1,-1]) prefetchSample(photos[(index+delta+photos.length)%photos.length]);
  });
}

photo.addEventListener("load",()=>{
  // Extract the tone locally, without storing another copy of the photo.
  try {
    const sample=document.createElement("canvas");
    sample.width=sample.height=1;
    const ctx=sample.getContext("2d");
    ctx.drawImage(photo,0,0,1,1);
    const [r,g,b]=ctx.getImageData(0,0,1,1).data;
    album.style.setProperty("--tone","rgb("+r+" "+g+" "+b+" / .58)");
  } catch {album.style.removeProperty("--tone");}
});
const nextIndex=()=>play?.next(pendingIndex??photoIndex,1) ?? ((pendingIndex??photoIndex)+1)%photos.length;
function showNextPhoto(index=nextIndex(),direction=1,sourceBall) {
  clearFinale();
  const opening=album.hidden || flight?.open===false || photoIndex<0;
  if(!opening && photoIndex!==index) effect("page");
  const orb=orbs.children[index];
  const angle=stopTurn();
  const item=photos[index];

  function display() {
    photoIndex=index;
    pendingIndex=undefined;
    selectOrb(orb);
    displayPhoto(item,index);
    photo.alt=item.title;
    $("photo-title").textContent=(item.date && play?.timeline ? item.date+" · " : "")+(item.wish || item.title);
    $("photo-count").textContent=`${index+1} / ${photos.length}`;
  }
  if (opening) {
    const source=sourceBall || photoBounds(orb);
    page.dataset.album="open";
    orbs.inert=true;
    particles?.album(true);
    nextButton.setAttribute("aria-expanded","true");
    display();
    album.hidden=false;
    flyPhoto(true,source);
  } else if (index===photoIndex) {
    straighten(angle);
  } else if (reduced.matches || flight) {
    particles?.lightPhoto.clear();
    display();
  } else {
    // Fetch during the turn, then swap the picture and caption together edge-on.
    prepareSample(item,"high");
    pendingIndex=index;
    turn=card.animate([{transform:angle},{transform:tilt(-90*direction)}],
      {duration:angle==="none" ? 135 : 110,easing:"ease-in",fill:"forwards"});
    turn.onfinish=()=>{
      turn.cancel();
      display();
      const rect=photo.getBoundingClientRect();
      particles?.lightPhoto.play(orb?.firstElementChild || item.image || photo,rect,rect,false,direction);
      straighten(tilt(90*direction));
    };
  }
}

nextButton.addEventListener("pointerenter",e=>{
  if (e.pointerType==="mouse") prefetchSample(photos[nextIndex()]);
});
nextButton.addEventListener("pointerdown",()=>prepareSample(photos[nextIndex()],"high"));
nextButton.addEventListener("click",()=>{
  stopDemo();
  showNextPhoto();
});
function closeAlbum(restoreFocus=false) {
  if (album.hidden || flight?.open===false) return;
  const angle=stopTurn();
  album.style.removeProperty("--tilt-x");
  album.style.removeProperty("--tilt-y");
  particles?.album(false);
  play?.closeImage();
  // Keep the camera clear of the returning frame, but enable the mode controls immediately.
  page.dataset.album="closing";
  nextButton.setAttribute("aria-expanded","false");
  if (restoreFocus) nextButton.focus();
  straighten(angle);
  flyPhoto(false);
}
$("close-photo").addEventListener("click",()=>{
  stopDemo();
  closeAlbum(true);
});
album.addEventListener("focusin",stopDemo);
function turnPage(direction) {
  if (album.hidden || flight?.open===false) return;
  stopDemo();
  showNextPhoto(play?.next(pendingIndex??photoIndex,direction) ?? ((pendingIndex??photoIndex)+direction+photos.length)%photos.length,direction);
}
photo.draggable=false;
// Avoid synthetic scrolling swallowing the next tap after a one-finger swipe.
photo.addEventListener("touchmove",e=>{
  if (e.touches.length===1 && e.cancelable) e.preventDefault();
},{passive:false});
photo.addEventListener("pointerdown",e=>{
  if (!e.isPrimary || e.button!==0 || flight?.open===false) return;
  photo.setPointerCapture(e.pointerId);
  swipe={x:e.clientX,y:e.clientY,width:Math.max(180,photo.offsetWidth)};
});
photo.addEventListener("pointermove",e=>{
  if (!swipe || !e.isPrimary || turn || flight || reduced.matches) return;
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
  if (card.style.transform || Math.abs(dx)>Math.max(4,Math.abs(dy))) {
    card.style.transform=tilt(58*Math.tanh(dx*2.4/swipe.width));
  }
});
function cancelSwipe() {
  if (!swipe) return;
  swipe=null;
  if (card.style.transform) straighten(stopTurn());
}
photo.addEventListener("pointerup",e=>{
  if (!swipe || !e.isPrimary) return;
  const dx=e.clientX-swipe.x, dy=e.clientY-swipe.y;
  if (Math.abs(dx)>Math.max(32,1.35*Math.abs(dy))) turnPage(dx<0 ? 1 : -1);
  else cancelSwipe();
});
photo.addEventListener("pointercancel",cancelSwipe);
photo.addEventListener("lostpointercapture",cancelSwipe);

const immerse=$("immerse");
function setImmersive(active) {
  wake();
  if (active && !$("lesson").hidden) $("end-lesson").click();
  if (active) page.dataset.immersive="";
  else delete page.dataset.immersive;
  immerse.setAttribute("aria-pressed",String(active));
  for (const panel of [page.querySelector(".controls"),page.querySelector(".top")]) panel.inert=active;
  $("immersion-tip").textContent=active ? "轻点空白处退出沉浸" : "";
}
immerse.addEventListener("click",()=>setImmersive(true));
function wake() {
  clearTimeout(hideTimer);
  delete page.dataset.idle;
  if (recording || reduced.matches || page.hasAttribute("data-opening") || !page.hasAttribute("data-demo")) return;
  hideTimer=setTimeout(()=>{
    if (!guide.hidden || page.dataset.camera || document.querySelector("dialog[open],button:focus-visible") ||
        page.hasAttribute("data-immersive") || !page.hasAttribute("data-demo")) return;
    page.dataset.idle="";
  },9000);
}
for (const type of ["pointermove","pointerdown","keydown"]) addEventListener(type,wake,{passive:true});
let tap,lastTap,hold;
function cancelHold() {
  clearTimeout(hold);
  tap=null;
}
field.addEventListener("pointerdown",e=>{
  if (!e.isPrimary || e.button!==0) return;
  tap=[e.clientX,e.clientY];
  if (!album.hidden || reduced.matches) return;
  const star=particles?.onStar(...tap);
  if (star || page.dataset.mode==="heart") hold=setTimeout(()=>{
    if (star && page.dataset.mode==="tree") wonder();
    else if (page.dataset.mode==="heart") particles.meteors();
    tap=null;
  },star ? 530 : 1100);
});
field.addEventListener("pointermove",e=>{
  if (tap && Math.hypot(e.clientX-tap[0],e.clientY-tap[1])>12) cancelHold();
});
field.addEventListener("pointercancel",cancelHold);
field.addEventListener("pointerup",e=>{
  if (tap && page.hasAttribute("data-immersive")) setImmersive(false);
  else if (tap && album.hidden) {
    const now=performance.now();
    if (lastTap && now-lastTap.time<380 && Math.hypot(lastTap.x-e.clientX,lastTap.y-e.clientY)<32) {
      particles?.firework(e.clientX/innerWidth,e.clientY/innerHeight);
      lastTap=null;
    } else lastTap={x:e.clientX,y:e.clientY,time:now};
  }
  cancelHold();
});
addEventListener("keydown",e=>{
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
  if (recording) {
    if (e.key==="Escape") recording.cancel();
    return;
  }
  if(page.hasAttribute("data-wonder")) { if(e.key==="Escape") endWonder();return; }
  if(e.target.matches("select,input")) return;
  if (e.key==="Escape" && !menu.hidden) { toggleMenu(false); menuButton.focus(); return; }
  if (e.key==="Escape" && opening) { skipOpening(); return; }
  if (e.key.toLowerCase()==="r" && particles) { replay(); return; }
  if (e.key==="Escape" && !$("lesson").hidden) { $("end-lesson").click(); return; }
  if (e.key==="Escape" && !guide.hidden) { toggleGuide(false); return; }
  const immersive=page.hasAttribute("data-immersive");
  if (e.key.toLowerCase()==="i" || (immersive && e.key==="Escape")) {
    setImmersive(!immersive);
    return;
  }
  if (play?.key(e)) return;
  if (e.key==="ArrowLeft" || e.key==="ArrowRight") {
    turnPage(e.key==="ArrowLeft" ? -1 : 1);
    return;
  }
  if (e.key!=="Escape") return;
  if (document.fullscreenElement) {
    toggleFullscreen();
    return;
  }
  if (album.hidden) return;
  stopDemo();
  closeAlbum(true);
});
bindEditor({
  samples:photoAssets,
  open:()=>{stopDemo();play?.exit();},
  apply(files,initial,stored) {
    if (library!==photoAssets) library.forEach(item=>URL.revokeObjectURL(item.src));
    library=files.length ? files.map(({file,thumb,wish,date},i)=>({
      src:URL.createObjectURL(file),thumb,wish,date,title:`我的照片 ${i+1}`
    })) : photoAssets;
    if (initial && (story || location.hash.startsWith("#parcel="))) return;
    photos=library;
    photoIndex=-1;
    updateHeartPhotos();
    if (initial) play?.refresh();
    if (!initial || !album.hidden) showNextPhoto(0);
    if (!initial) showStatus(stored ? "" : "浏览器未能保存更改。本次预览仍可使用，刷新后会还原。");
  }
});
play=particles && bindActivities({
  particles,page,field,album,photos:()=>photos,choose:chooseMode,open:showNextPhoto,
  close:closeAlbum,stop:stopDemo,guide:toggleGuide,reduced,preload:i=>prefetchSample(photos[i])
});
if(!particles) document.querySelectorAll("[data-play]").forEach(btn=>btn.disabled=true);
const camera=$("camera");
const hands=bindCamera({
  button:camera,feed:$("camera-feed"),video:$("camera-video"),
  indicator:$("camera-indicator"),showStatus,canOpenGift,onReady:stopDemo,
  handFrame(hand) {
    if(page.hasAttribute("data-wonder")) return;
    if(!hand?.duo?.heart || hand.duo.trigger) heartHold=false;
    if(!heartHold && hand?.pair?.heart && hand.duo.heldMs>=3000 && !play?.active &&
        album.hidden && !document.querySelector("dialog[open]")) {
      heartHold=true;
      wonder();
    }
    play?.handFrame(hand);
  },
  playFeedback:()=>play?.feedback,
  onGesture(state) {
    if (page.hasAttribute("data-wonder") || document.querySelector("dialog[open]")) return;
    stopDemo();
    if (play?.gesture(state)) return;
    if (state==="planet" || state==="explode") {
      if (page.dataset.album) return;
      chooseMode("scatter");
      if (state==="planet") {
        particles?.globe(true);
        page.dataset.planet="";
        field.setAttribute("aria-label","双手聚成的发光星球");
      } else particles?.explode();
    }
    else if (state==="toss") return;
    else if (state==="close") closeAlbum();
    else if (state==="photo") showNextPhoto(particles?.aimed);
    else if (state==="unbox") unwrap();
    else if (state==="pair") {
      chooseMode("heart");
      particles?.pairHeart();
    }
    else chooseMode(state);
  },
  onPair(pair,action) {
    if (play?.active || page.hasAttribute("data-wonder") || document.querySelector("dialog[open]") || page.dataset.album) return;
    particles?.magic.pair(pair,action);
    if (action==="hold") stopDemo();
  },
  sweep(direction,y) {
    if (!play?.active && !document.querySelector("dialog[open]") && !page.dataset.album && !page.hasAttribute("data-wonder")) {
      particles?.magic.sweep(direction,y);
      particles?.gust(direction);
    }
  },
  orient:(...args)=>{ if (!play?.active && !page.hasAttribute("data-wonder")) particles?.orient(...args); },
  aim(tip,reset) {
    if(play?.active || page.hasAttribute("data-wonder")) return false;
    const previous=particles?.aimed;
    const selected=particles?.aim(document.querySelector("dialog[open]") ? null : tip,reset);
    const current=particles?.aimed;
    if (current!==undefined && current!==previous) prefetchSample(photos[current]);
    return selected;
  },
  meteors:()=>{if(!play?.active) particles?.meteors();}
});
if (!particles) $("replay").disabled=true;

let demoTimer,demoStep=0,sequence,remaining,due;
const today=new Date();
const christmas=today.getMonth()===11 && today.getDate()===25;
let heartHold,wonderFrame;
function endWonder() {
  cancelAnimationFrame(wonderFrame);
  delete page.dataset.wonder;
  delete particles.options.wonder;
  $("end-wonder").hidden=$("wish-star").hidden=true;
  chooseMode("tree");
}
function wonder() {
  if(!particles || recording || page.hasAttribute("data-wonder")) return;
  stopDemo();
  toggleGuide(false);
  if(page.hasAttribute("data-immersive")) setImmersive(false);
  chooseMode("tree");
  particles.orient(0,0);
  particles.aim(null,true);
  particles.illuminate();
  const photo=photos[photoIndex] || photos[0],star=$("wish-star");
  star.querySelector("img").src=photo.src;
  star.querySelector("span").textContent=story?.wish || photo.wish || words;
  page.dataset.wonder="";
  $("end-wonder").hidden=false;
  const start=performance.now();
  if(!reduced.matches) particles.options.wonder=start;
  const events=[
    [3000,()=>chooseMode("heart")],
    [4500,()=>{star.hidden=false;particles.meteors();}],
    [5650,()=>{particles.fly();particles.firework(.25,.39);particles.firework(.78,.35,.48);}],
    [7100,()=>{star.hidden=true;chooseMode("tree");particles.illuminate();}],
    [8000,endWonder]
  ];
  function step(now) {
    while(events.length && now-start>=events[0][0]) events.shift()[1]();
    if(events.length) wonderFrame=requestAnimationFrame(step);
  }
  wonderFrame=requestAnimationFrame(step);
}
$("play-wonder").onclick=wonder;
$("end-wonder").onclick=endWonder;
function lightTree() {
  particles.illuminate();
  particles.fly();
  particles.firework(.27,.32,.96);
  particles.firework(.78,.29,1.58);
  if (christmas) particles.firework(.53,.19,2.24);
}
const demo=[
  [4200,()=>{
    chooseMode("gift");
    particles.openGift();
    prefetchSample(photos[0]);
  }],
  [6500,()=>{chooseMode("heart");if (christmas) particles.meteors();}],
  [4200,()=>showNextPhoto()],
  [3150,()=>showNextPhoto()],
  [3150,()=>closeAlbum()],
  [1690,lightWords],
  [4150,()=>chooseMode("scatter")],
  [3590,()=>{chooseMode("tree");if (christmas) lightTree();}]
];

function queueDemo() {
  if (opening || document.hidden || $("stationery").open || !page.hasAttribute("data-demo") || demoTimer!==undefined) return;
  const [delay,show]=sequence[demoStep];
  const wait=remaining??delay;
  remaining=undefined;
  due=performance.now()+wait;
  demoTimer=setTimeout(()=>{
    demoTimer=undefined;
    if (particles.openingGift && sequence===demo) {
      remaining=100;
    } else {
      show();
      demoStep=(demoStep+1)%sequence.length;
    }
    queueDemo();
  },wait);
}

function pauseDemo() {
  if (demoTimer===undefined) return;
  remaining=Math.max(0,due-performance.now());
  clearTimeout(demoTimer);
  demoTimer=undefined;
}
let opening=false;
function finishOpening() {
  if (!opening) return;
  opening=false;
  delete page.dataset.opening;
  particles.endOpening();
  save("intro-seen","1");
}
function startOpening(startedAt) {
  stopDemo();
  chooseMode("tree");
  toggleGuide(false);
  if (!$("lesson").hidden) $("end-lesson").click();
  if (reduced.matches) { begin(demo); return; }
  opening=true;
  page.dataset.opening="";
  page.dataset.demo="";
  particles.opening(()=>{
    finishOpening();
    begin(demo);
  },startedAt);
}
function skipOpening() {
  if (!opening) return;
  finishOpening();
  begin(demo);
}
$("skip").onclick=skipOpening;
field.addEventListener("pointerdown",skipOpening);
function stopDemo() {
  if (page.hasAttribute("data-surprise")) {
    particles.magic.orb(false);
    delete page.dataset.surprise;
  }
  finishOpening();
  pauseDemo();
  remaining=undefined;
  delete page.dataset.demo;
  wake();
}
function begin(steps,index=0) {
  sequence=steps;
  demoStep=index;
  page.dataset.demo="";
  wake();
  queueDemo();
}

document.addEventListener("visibilitychange",()=>{
  if (document.hidden) pauseDemo();
  else queueDemo();
});
field.addEventListener("pointerdown",()=>{
  if (page.dataset.mode==="scatter") stopDemo();
});

const hear=$("hear-wish");
let narration;
function listenWish(mix=false) {
  narration?.pause();
  narration=new Audio(story.voice);
  narration.onplay=()=>{hear.textContent="暂停语音";};
  narration.onpause=()=>{hear.textContent="听语音祝福";};
  const started=mix ? musicPosition?.voice(narration) : narration.play();
  started?.catch(()=>{hear.textContent="听语音祝福";});
}
hear.onclick=()=>{
  if(narration && !narration.paused) narration.pause();
  else listenWish();
};
function revealWish() {
  $("wish").hidden=false;
  if(story.voice) listenWish(true);
  if(!reduced.matches && !recording) {
    const blessing=$("blessing");
    blessing.replaceChildren(...Array.from(story.wish,(char,i)=>{
      const span=document.createElement("span");
      span.textContent=char;
      span.animate([{opacity:0},{opacity:1}],{duration:360,delay:310+i*55,fill:"backwards"});
      return span;
    }));
  }
  if (reduced.matches || recording || !story.to) return;
  const label=$("recipient"),box=label.getBoundingClientRect();
  const x=innerWidth*(innerWidth/innerHeight>1.1 ? .573 : .5)-box.x-box.width/2;
  const y=innerHeight*.37-box.y-box.height/2;
  const scale=Math.min(2.35,innerWidth*.73/Math.max(1,box.width));
  const rise=(dy,k)=>"translate("+x+"px,"+(y+dy)+"px) scale("+k+")";
  label.animate([
    {opacity:0,transform:rise(65,.5)},
    {opacity:1,transform:rise(1,scale),offset:.24,textShadow:"0 1px 3px #260513,0 0 7px #1b0713,0 0 1em #220514"},
    {opacity:1,transform:rise(-14,scale*.94),offset:.60,easing:"cubic-bezier(.46,0,.18,1)",textShadow:"0 1px 3px #260513,0 0 7px #1b0713,0 0 1em #220514"},
    {opacity:1,transform:"none"}
  ],{duration:1540});
}

function showStory(data,video=false) {
  play?.exit(false);
  stopDemo();
  toggleGuide(false);
  if (!$("lesson").hidden) $("end-lesson").click();
  if (video) hands.stop();
  story=data;
  narration?.pause();
  hear.hidden=!story.voice;
  hear.textContent="听语音祝福";
  $("recipient").getAnimations().forEach(animation=>animation.cancel());
  $("replay").textContent="重看贺卡";
  $("recipient").textContent=story.to;
  $("blessing").textContent=story.wish;
  $("signature").textContent=story.signature ? "— "+story.signature : "";
  applyCardTheme(story.theme);
  $("wish").hidden=true;
  if (!album.hidden) {
    cancelAnimationFrame(frameId);
    flight=undefined;
    stopTurn();
    selectOrb(null);
    particles.lightPhoto.clear();
    album.hidden=true;
    album.removeAttribute("data-flight");
    orbs.inert=false;
    particles.album(false);
    delete page.dataset.album;
    nextButton.setAttribute("aria-expanded","false");
  }
  chooseMode(story.intro);
  particles.reset();
  photos=story.photos.length ? story.photos.map((src,i)=>({src,wish:story.notes[i],title:"冬日回忆 "+(i+1)})) : photoAssets;
  photoIndex=-1;
  updateHeartPhotos();
  musicPosition?.select(story.music);
  // Schedule the story in beats of the built-in arrangement. A personal
  // recording supplies its own live energy for the particles.
  const beat=60000/105;
  const steps=[
    [1,()=>{
      if (story.intro==="tree") lightTree();
      else if (story.intro==="heart") particles.meteors();
      else particles.fly();
      prefetchSample(photos[0]);
    }],
    [4,()=>{chooseMode("gift");page.dataset.surprise="gift";particles.openGift(true);}],
    [3,revealWish],
    [6,()=>{
      page.dataset.surprise="orb";
      if (!reduced.matches) particles.magic.orb(true);
    }],
    ...photos.map((_,index)=>[index ? 4 : 2,()=>{
      const bounds=field.getBoundingClientRect();
      const d=.16*Math.min(bounds.width,bounds.height);
      const source=!index && !reduced.matches ? new DOMRect(bounds.x+(bounds.width-d)/2,bounds.y+bounds.height*.464-d/2,d,d) : null;
      showNextPhoto(index,1,source);
      page.dataset.surprise="gallery";
    }]),
    [4,()=>{
      const name=story.to || "圣诞快乐";
      particles.write(name);
      names.text="粒子文字 · "+name;
      chooseMode("text");
      page.dataset.surprise="name";
    }],
    [5,()=>{chooseMode("heart");page.dataset.surprise="heart";}],
    [2,()=>{
      particles.meteors();
      const item=photos[0];
      keepsake.src=item.image?.currentSrc || item.preview?.data || item.src;
      keepsake.hidden=false;
      page.dataset.ending="";
    }],
    [5,()=>{stopDemo();recording?.finish();}]
  ].map(([beats,fn])=>[Math.round(beat*beats),fn]);
  if (video) {
    const duration=steps.reduce((sum,[delay])=>sum+delay,0);
    recording=recordStory(particles,musicPosition,story,duration,message=>{
      recording=undefined;
      stopDemo();
      $("wish").hidden=false;
      showStatus(message);
    });
  }
  begin(steps);
}

function replay() {
  stopDemo();
  toggleGuide(false);
  if (!$("lesson").hidden) $("end-lesson").click();
  if (story) showStory(story);
  else {
    chooseMode("tree");
    photoIndex=-1;
    if (christmas) lightTree();
    begin(demo);
  }
}
$("replay").onclick=replay;
if (!particles) $("letter").disabled=true;
const greeting=particles && bindLetter({
  snapshot:()=>particles.snapshot(),
  pause:()=>{if (opening) skipOpening();pauseDemo();},resume:queueDemo,
  preview:showStory,
  library:()=>library===photoAssets ? [] : library,
  muted:()=>$("music").getAttribute("aria-pressed")!=="true"
});
const openingRequested=page.hasAttribute("data-opening");
delete page.dataset.opening;
if (particles && greeting) showStory(greeting);
else if (particles && openingRequested && !reduced.matches) startOpening(window.winterIntroAt);
else if (particles && ["#orbit","#snow","#ink","#practice","#spells"].includes(location.hash)) play.enter(location.hash.slice(1));
else if (particles && location.hash==="#wonder") wonder();
else if (particles && location.hash==="#parcels") {chooseMode("gift"); unwrap();}
else if (particles && location.hash==="#heart-demo") chooseMode("heart");
else if (particles && location.hash==="#photo-demo") { chooseMode("gift"); begin(demo,2); }
else if (particles && !location.hash.startsWith("#parcel=")) replay();
window.winterStart?.();
