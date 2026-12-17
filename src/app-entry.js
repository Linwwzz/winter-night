import {bindEditor} from "./album.js";
import {createParticles} from "./particles.js";
import {bindCamera} from "./camera.js";
import {bindMusic} from "./music.js";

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
bindMusic($("music"));
guideButton.addEventListener("click",()=>{
  guide.hidden=!guide.hidden;
  guideButton.setAttribute("aria-expanded",String(!guide.hidden));
});
const photoAssets=[
  {src:"./assets/fir.webp",title:"星星树"},
  {src:"./assets/snowman.webp",title:"雪人来信"},
  {src:"./assets/duck.webp",title:"雪地小鸭"},
  {src:"./assets/penguin.webp",title:"冬日企鹅"},
  {src:"./assets/cabin.webp",title:"雪夜木屋"},
  {src:"./assets/ribbon.webp",title:"丝带礼物"},
  {src:"./assets/lantern.webp",title:"林间灯火"},
  {src:"./assets/cocoa.webp",title:"窗边热可可"}
];
const names={gift:"红色粒子圣诞礼盒与绿色蝴蝶结",tree:"由发光粒子组成的圣诞树",scatter:"散开的发光粒子",heart:"由发光粒子组成的爱心"};
const showStatus=text=>{$("status").textContent=text;};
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

let photos=photoAssets, photoIndex=-1, particles;
const editor=$("editor");
let selectedOrb, flight, turn, frameId;
// Keep the full particle show on desktop, including embedded browser windows.
const reduced=matchMedia("(prefers-reduced-motion: reduce) and (pointer: coarse) and (hover: none)");

function updateHeartPhotos() {
  orbs.replaceChildren(...Array.from({length:Math.min(21,photos.length)},(_,i)=>{
    const button=document.createElement("button");
    button.setAttribute("aria-label",`查看照片 ${i+1}`);
    const img=new Image();
    img.alt="";
    img.src=photos[i].src;
    button.append(img);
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
  particles=createParticles(field,reduced);
} catch (error) {
  field.innerHTML='<p class="fallback">此浏览器暂时无法绘制粒子。<br>请用启用 WebGL 的浏览器打开。</p>';
  document.querySelectorAll(".segments button").forEach(button=>button.disabled=true);
  console.error(error);
}

function chooseMode(mode) {
  closeAlbum();
  if (!particles || page.dataset.mode===mode) return;
  page.dataset.mode=mode;
  field.setAttribute("aria-label",names[mode]);
  document.querySelectorAll(".segments button").forEach(button=>{
    button.setAttribute("aria-pressed",String(button.dataset.mode===mode));
  });
  particles.mode(mode);
}

const canOpenGift=()=>page.dataset.mode==="gift" && album.hidden && !editor.open;
document.querySelectorAll(".segments button").forEach(button=>{
  button.addEventListener("click",()=>{
    stopDemo();
    if (button.dataset.mode==="gift" && canOpenGift()) particles.openGift();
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
  album.setAttribute("data-flight","");
}
photo.addEventListener("load",measureFrame);
addEventListener("resize",measureFrame);

// Keep the image undistorted as the circular crop opens into a full-size frame.
function flyPhoto(open,source) {
  cancelAnimationFrame(frameId);
  const start=open ? 0 : (flight?.progress ?? 1);
  let previous=performance.now();
  flight={open,progress:start};
  measureFrame();
  function draw(now) {
    // Image decoding or a slow first frame must not skip the visible round stage.
    const dt=open && !photo.complete ? 0 : Math.max(0,Math.min(50,now-previous));
    previous=now;
    const t=Math.min(1,Math.max(0,flight.progress+dt/(open ? 400 : -650)));
    if (t===(open ? 1 : 0)) {
      flight=undefined;
      album.removeAttribute("data-flight");
      album.hidden=!open;
      if (!open) selectOrb(null);
      return;
    }
    // On the way back the destination keeps moving with the particles and palm.
    const orb=open ? source : (selectedOrb ?? nextButton).getBoundingClientRect();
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
  if (!turn) return "none";
  const angle=getComputedStyle(card).transform;
  turn.onfinish=null;
  turn.cancel();
  turn=undefined;
  return angle;
}

function showNextPhoto(index=(photoIndex+1)%photos.length) {
  const flipping=!album.hidden && !flight && photoIndex>=0 && !reduced.matches;
  const orb=orbs.children[index];
  const angle=stopTurn();
  photoIndex=index;
  const item=photos[index];
  page.dataset.album="";
  orbs.inert=true;
  particles?.album(true);
  nextButton.setAttribute("aria-expanded","true");
  $("photo-count").textContent=`${index+1} / ${photos.length}`;

  function display() {
    const source=(orb ?? nextButton).getBoundingClientRect();
    selectOrb(orb);
    photo.src=item.src;
    photo.alt=item.title;
    $("photo-title").textContent=item.title;
    album.hidden=false;
    flyPhoto(true,source);
  }
  if (!flipping) {
    display();
  } else {
    // Turn the previous frame away before lifting the next picture from its orb.
    turn=card.animate([{transform:angle},{transform:"perspective(1200px) rotateY(-90deg) scale(.84)"}],
      {duration:220,easing:"ease-in",fill:"forwards"});
    turn.onfinish=()=>{
      stopTurn();
      display();
    };
  }
}

nextButton.addEventListener("click",()=>{
  stopDemo();
  showNextPhoto();
});
function closeAlbum(restoreFocus=false) {
  if (album.hidden || flight?.open===false) return;
  const angle=stopTurn();
  delete page.dataset.album;
  orbs.inert=false;
  particles?.album(false);
  nextButton.setAttribute("aria-expanded","false");
  if (restoreFocus) nextButton.focus();
  if (angle!=="none") turn=card.animate([{transform:angle},{transform:"none"}],{duration:280,easing:"ease-out"});
  flyPhoto(false);
}
$("close-photo").addEventListener("click",()=>{
  stopDemo();
  closeAlbum(true);
});
album.addEventListener("focusin",stopDemo);
addEventListener("keydown",e=>{
  if (editor.open || e.key!=="Escape" || e.repeat) return;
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
  open:stopDemo,
  apply(files,initial,stored) {
    if (photos!==photoAssets) photos.forEach(item=>URL.revokeObjectURL(item.src));
    photos=files.length ? files.map((file,i)=>({
      src:URL.createObjectURL(file),title:`我的照片 ${i+1}`
    })) : photoAssets;
    photoIndex=-1;
    updateHeartPhotos();
    if (!initial || !album.hidden) showNextPhoto();
    if (!initial) showStatus(stored ? "" : "浏览器未能保存更改。本次预览仍可使用，刷新后会还原。");
  }
});
const camera=$("camera");
camera.addEventListener("click",stopDemo);
bindCamera({
  button:camera,feed:$("camera-feed"),video:$("camera-video"),
  indicator:$("camera-indicator"),showStatus,canOpenGift,
  onGesture(state) {
    if (editor.open) return;
    if (state==="close") closeAlbum();
    else if (state==="photo") showNextPhoto();
    else if (state==="unbox") particles?.openGift();
    else chooseMode(state);
  },
  orient:(x,y,zoom)=>particles?.orient(x,y,zoom)
});

let demoTimer;
let demoStep=0;
const demo=[
  [4200,()=>chooseMode("scatter")],
  [4350,()=>{chooseMode("gift");particles.openGift();}],
  [6500,()=>chooseMode("heart")],
  [4200,()=>chooseMode("scatter")],
  [2920,showNextPhoto],
  [3300,showNextPhoto],
  [3300,()=>closeAlbum()],
  [1150,()=>chooseMode("tree")]
];

function queueDemo() {
  const [delay,show]=demo[demoStep];
  demoTimer=setTimeout(function advance(){
    if (particles.openingGift) {
      demoTimer=setTimeout(advance,100);
      return;
    }
    show();
    demoStep=(demoStep+1)%demo.length;
    queueDemo();
  },delay);
}

function stopDemo() {
  clearTimeout(demoTimer);
  delete page.dataset.demo;
}

document.addEventListener("visibilitychange",()=>{
  if (!page.hasAttribute("data-demo")) return;
  if (document.hidden) clearTimeout(demoTimer);
  else queueDemo();
});
field.addEventListener("pointerdown",()=>{
  if (page.dataset.mode==="scatter") stopDemo();
});

if (particles && location.hash==="#heart-demo") {
  chooseMode("heart");
} else if (particles) {
  page.dataset.demo="";
  if (location.hash==="#photo-demo") {
    chooseMode("gift");
    demoStep=4;
  }
  if (!document.hidden) queueDemo();
}
