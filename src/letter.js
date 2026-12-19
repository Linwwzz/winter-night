const $=id=>document.getElementById(id);
// The file build is self-contained. Keep its pristine markup before it contains
// any photos from the local album, text fields or live camera state.
const template=!document.querySelector("script[src]") ? "<!doctype html>\n"+document.documentElement.outerHTML : null;

function download(blob,name) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

// Draw only the artwork. Never sample the video, hand overlay or controls.
function paint(canvas,scene,{to,wish},video=false,age=2) {
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext("2d");
  const album=!$("album").hidden;
  const mode=album ? "scatter" : document.querySelector(".page").dataset.mode;
  const ending=!$("keepsake").hidden;
  const color={tree:"#06302c",scatter:"#0b1429",gift:"#410616",heart:"#641332",text:"#10142a"}[mode];
  const background=ctx.createRadialGradient(.57*w,.48*h,0,.57*w,.48*h,Math.max(w,h)*.67);
  background.addColorStop(0,color);
  background.addColorStop(1,"#02050c");
  ctx.save();
  ctx.fillStyle=background;
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(scene,0,0,w,h);
  const bounds=scene.getBoundingClientRect();
  ctx.save();
  ctx.scale(w/bounds.width,h/bounds.height);
  ctx.translate(-bounds.x,-bounds.y);
  for (const img of document.querySelectorAll(ending ? "#keepsake" : "#heart-photos img,#photo")) {
    if (!img.complete || !img.naturalWidth || !img.offsetWidth) continue;
    const round=!img.id,parent=img.parentElement;
    if (round && (parent.style.visibility==="hidden" || parent.hasAttribute("data-picked"))) continue;
    const {x,y,width,height}=img.getBoundingClientRect();
    if (width<1 || height<1) continue;
    ctx.save();
    ctx.globalAlpha=round ? Number(parent.style.opacity)*(album ? .72 : 1) : 1;
    ctx.beginPath();
    const opening=!round && $("album").hasAttribute("data-flight");
    const zoom=opening ? Number($("album").style.getPropertyValue("--zoom")) : 1;
    const radius=opening ? parseFloat($("album").style.getPropertyValue("--round"))*zoom : 0;
    if (round) ctx.arc(x+width/2,y+height/2,width/2,0,2*Math.PI);
    else if (radius && ctx.roundRect) ctx.roundRect(x,y,width,height,radius);
    else ctx.rect(x,y,width,height);
    ctx.lineWidth=round ? 3 : 18*zoom;
    ctx.strokeStyle="#ffdf96";
    ctx.shadowBlur=15;
    ctx.shadowColor="#e09b4a";
    ctx.stroke();
    if (!round) {
      ctx.lineWidth=12*zoom;
      ctx.strokeStyle="#b77732";
      ctx.stroke();
      ctx.lineWidth=10*zoom;
      ctx.strokeStyle="#ffebb7";
      ctx.stroke();
    }
    ctx.shadowBlur=0;
    ctx.clip();
    if (!round) ctx.globalAlpha=Number($("album").style.getPropertyValue("--clarity") || 1);
    const s=Math.max(width/img.naturalWidth,height/img.naturalHeight);
    const iw=img.naturalWidth*s,ih=img.naturalHeight*s;
    if (round || opening) ctx.drawImage(img,x+(width-iw)/2,y+(height-ih)/2,iw,ih);
    else ctx.drawImage(img,x,y,width,height);
    ctx.restore();
  }
  ctx.restore();

  if (mode==="text") { ctx.restore();return; }
  const wide=w/h>1.1 && !album;
  const x=wide ? w*.055 : w*.5;
  const y=wide ? h*.445 : album && !video ? h*.872 : h*.098;
  const size=Math.min(w*(wide ? .065 : .106),h*(album && !video ? .055 : .095));
  ctx.textAlign=wide ? "left" : "center";
  ctx.shadowColor="#020409";
  ctx.shadowBlur=size*.17;
  ctx.fillStyle="#ffe2af";
  ctx.font="italic "+size+"px Georgia,serif";
  if (wide) ctx.fillText("Merry",x,y);
  const base=y+(wide ? size*.97 : 0);
  ctx.fillText((wide ? "Christmas" : "Merry Christmas")+(ending ? " ♥" : ""),x,base,w*(wide ? .255 : .85));
  const line=Array.from((to ? to+" · " : "")+wish);
  const limit=wide ? 12 : 18;
  const step=Math.min((wide ? .032 : .030)*h,w*(wide ? .031 : .062));
  ctx.font=.72*step+"px 'Songti SC','SimSun',serif";
  ctx.fillStyle="#fff5e3";
  if (video && to && age<1.54 && !$("wish").hidden) {
    const travel=Math.min(1,Math.max(0,(age-.87)/.67));
    const t=travel*travel*(3-2*travel);
    const rise=Math.min(1,age/.32);
    ctx.globalAlpha=rise*(1-t);
    const center=h*(.48-.10*rise-.24*t);
    ctx.font="600 "+(w*(.05+.07*rise))+"px 'Songti SC','SimSun',serif";
    ctx.save();
    ctx.translate(x,center-w*.04);
    ctx.scale(Math.min(w*.55,ctx.measureText(to).width*.77+w*.11),w*.16);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,"#190417f0");
    shade.addColorStop(.6,"#190417ad");
    shade.addColorStop(1,"#19041700");
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.fillStyle="#fff0b9";
    ctx.shadowBlur=10;
    ctx.lineWidth=w*.005;
    ctx.strokeStyle="#3d1007";
    ctx.strokeText(to,x,center,w*.79);
    ctx.fillText(to,x,center,w*.79);
  }
  if (!video || !$("wish").hidden && (!to || age>=1.54)) {
    for(let i=0;i<line.length;i+=limit) {
      ctx.fillText(line.slice(i,i+limit).join(""),x,base+step*(1.42+i/limit),w*(wide ? .25 : .86));
    }
  }
  ctx.restore();
}

// Files are rendered again so camera metadata and original names stay private.
async function picture(item) {
  const url=item.src || URL.createObjectURL(item);
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/webp",.9);
  } finally { if (!item.src) URL.revokeObjectURL(url); }
}

async function song(file) {
  if (!/^audio\/[\w.+-]+$/.test(file.type)) throw new Error();
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
  await new Promise((resolve,reject)=>{
    const audio=new Audio();
    const timer=setTimeout(reject,12000);
    audio.onloadedmetadata=()=>{ clearTimeout(timer); resolve(); };
    audio.onerror=()=>{ clearTimeout(timer); reject(); };
    audio.preload="metadata";
    audio.src=data;
  });
  return data;
}

let recordFormat=window.MediaRecorder?.isTypeSupported && HTMLCanvasElement.prototype.captureStream &&
  ["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/mp4","video/webm"]
    .find(type=>MediaRecorder.isTypeSupported(type));

// Some encoders return a playable audio stream even when all canvas frames
// were dropped. The opening tree and the open box must also look different.
function hasRecording(file,duration) {
  return new Promise(resolve=>{
    const video=document.createElement("video"),url=URL.createObjectURL(file);
    const timer=setTimeout(()=>finish(false),8000);
    function finish(ok) {
      clearTimeout(timer);
      video.onerror=video.onloadeddata=video.onseeked=null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(ok);
    }
    video.muted=video.playsInline=true;
    video.preload="auto";
    video.onerror=()=>finish(false);
    video.onloadeddata=()=>{
      if (!video.videoWidth || !video.videoHeight) return finish(false);
      if (video.duration>0 && video.duration*1000<duration-1100) return finish(false);
      // Streaming WebM may have no seek table. Keep its decoded first frame.
      if (!Number.isFinite(video.duration) || video.duration<10 ||
          !video.seekable.length || video.seekable.end(0)<8) return finish(true);
      const sample=document.createElement("canvas");
      sample.width=12;
      sample.height=20;
      const times=[.7,2.4,7];
      let last;
      video.onseeked=()=>{
        try {
          sample.getContext("2d").drawImage(video,0,0,12,20);
          const frame=sample.toDataURL();
          if (last===frame || !times.length) return finish(last!==frame);
          last=frame;
          video.currentTime=times.shift();
        } catch { finish(false); }
      };
      video.currentTime=times.shift();
    };
    video.src=url;
  });
}

export function recordStory(particles,music,card,duration,complete) {
  const panel=$("recording"),page=document.querySelector(".page");
  const canvas=document.createElement("canvas");
  canvas.width=720;
  canvas.height=1280;
  const chunks=[];
  let stream,sound,recorder,started,revealed,next=0,ending=false,done=false;
  const cancel=()=>finish("已取消录制。");
  const hide=()=>{if (document.hidden) finish("切到后台，录制已取消。");};
  const fail=()=>finish("当前浏览器无法录制，可以用「导出贺卡」保存动画。");
  function finish(message) {
    if (ending) return;
    ending=true;
    particles.capture();
    document.removeEventListener("visibilitychange",hide);
    async function dispose() {
      if (done) return;
      done=true;
      stream?.getTracks().forEach(track=>track.stop());
      sound?.close();
      if (!message && chunks.length) {
        const mp4=recordFormat.startsWith("video/mp4");
        const file=new Blob(chunks,{type:mp4 ? "video/mp4" : "video/webm"});
        panel.querySelector("span").textContent="正在检查视频画面…";
        $("cancel-record").hidden=true;
        if (await hasRecording(file,duration).catch(()=>false)) {
          download(file,"冬夜来信-圣诞贺卡."+(mp4 ? "mp4" : "webm"));
          message="竖屏视频已生成"+(sound ? "。" : "，本次为静音视频。");
        } else {
          const alternative="video/webm;codecs=vp8,opus";
          if (mp4 && MediaRecorder.isTypeSupported(alternative)) {
            recordFormat=alternative;
            message="未录到完整画面。再次导出将改用 WebM。";
          } else message="未录到完整画面，请重试或选择「导出贺卡」。";
        }
        $("cancel-record").hidden=false;
      }
      panel.hidden=true;
      $("cancel-record").onclick=null;
      canvas.remove();
      page.inert=false;
      delete page.dataset.recording;
      particles.resize();
      complete(message || "录制未完成，请重试。");
    }
    if (recorder && recorder.state!=="inactive") {
      recorder.onstop=dispose;
      recorder.stop();
    } else dispose();
  }
  try {
    panel.prepend(canvas);
    page.dataset.recording="";
    page.inert=true;
    panel.hidden=false;
    $("cancel-record").onclick=cancel;
    particles.resize();
    stream=canvas.captureStream();
    sound=music?.record();
    if (sound) stream.addTrack(sound.track);
    recorder=new MediaRecorder(stream,{mimeType:recordFormat,videoBitsPerSecond:6500000});
    recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    recorder.onerror=fail;
    document.addEventListener("visibilitychange",hide);
    particles.capture((frame,now)=>{
      if (now+.8<next) return;
      if (now-next>1000/30) next=now;
      next+=1000/30;
      try {
        if (!$("wish").hidden) revealed??=now;
        paint(canvas,frame,card,true,(now-(revealed??now))/1000);
        if (started===undefined) {
          recorder.start(1000);
          started=now;
        }
        const seconds=Math.max(1,Math.ceil((duration-now+started)/1000));
        const label=panel.querySelector("span");
        const text=(sound ? "正在录制" : "静音录制")+" · 剩余约 "+seconds+" 秒";
        if (label.textContent!==text) label.textContent=text;
      } catch { fail(); }
    });
  } catch { queueMicrotask(fail); }
  return {finish,cancel};
}

export function bindLetter({snapshot,pause,resume,preview,library,muted}) {
  const dialog=$("stationery"),info=$("wish-info"),defaultInfo=info.textContent;
  const name=$("to"),greeting=$("greeting");
  const embedded=document.querySelector('meta[name="winter-wish"]').content;
  const params=new URLSearchParams(embedded || location.hash.slice(1));
  const media=document.querySelector('meta[name="winter-media"]').content;
  let photos=[],music="",title="";
  if (media) {
    try {
      const stored=JSON.parse(decodeURIComponent(media));
      if (Array.isArray(stored.photos)) photos=stored.photos.filter(s=>typeof s==="string" && /^data:image\/(webp|png|jpeg);base64,/.test(s));
      if (typeof stored.music==="string" && /^data:audio\/[\w.+-]+;base64,/.test(stored.music)) music=stored.music;
    } catch { /* Damaged media can still open as a text greeting. */ }
  }
  const read=()=>({to:name.value.trim(),wish:greeting.value.trim() || greeting.placeholder});
  const card=()=>({...read(),photos,music});
  function update(message) {
    $("photo-info").textContent=photos.length ? "贺卡照片 · "+photos.length+" 张" : "示例照片";
    $("song-info").textContent=music ? title || "贺卡音乐" : "铃儿响叮当";
    $("clear-photos").hidden=!photos.length;
    $("clear-music").hidden=!music;
    $("use-album").hidden=!library().length;
    info.textContent=message || defaultInfo;
  }
  function busy(value) {
    dialog.querySelectorAll("button").forEach(button=>button.disabled=value);
    dialog.oncancel=value ? event=>event.preventDefault() : null;
  }
  async function choosePhotos(files) {
    if (!files.length) return;
    busy(true);
    const next=[];
    for (const file of files) {
      info.textContent="正在处理照片 "+(next.length+1)+" / "+files.length;
      try { next.push(await picture(file)); } catch { /* Keep the readable pictures. */ }
    }
    if (next.length) photos=next;
    busy(false);
    update(next.length===files.length ? "" : "有 "+(files.length-next.length)+" 张照片无法读取，已跳过。");
  }
  $("pick-photos").onclick=()=>$("card-photos").click();
  $("pick-music").onclick=()=>$("card-music").click();
  $("use-album").onclick=()=>choosePhotos(library());
  $("clear-photos").onclick=()=>{photos=[];update();};
  $("clear-music").onclick=()=>{music=title="";update();};
  $("card-photos").onchange=e=>{
    const files=[...e.target.files];
    e.target.value="";
    choosePhotos(files);
  };
  $("card-music").onchange=async e=>{
    const file=e.target.files[0];
    e.target.value="";
    if (!file) return;
    busy(true);
    info.textContent="正在读取音乐…";
    try {
      music=await song(file);
      title=file.name;
      update();
    } catch { update("这段音乐无法播放，试试 MP3 或 WAV 文件。"); }
    finally { busy(false); }
  };
  $("letter").onclick=()=>{
    pause();
    update();
    video.title=muted() ? "音乐已关闭，导出的视频将静音" : "导出带音乐的竖屏视频";
    dialog.showModal();
    dialog.scrollTop=0;
  };
  $("cancel-wish").onclick=()=>dialog.close();
  dialog.onclose=resume;
  $("wish-form").onsubmit=e=>{
    e.preventDefault();
    dialog.close();
    preview(card());
  };
  $("save-scene").onclick=async()=>{
    try {
      const scene=snapshot(),canvas=document.createElement("canvas");
      canvas.width=scene.width;
      canvas.height=scene.height;
      paint(canvas,scene,read());
      download(await new Promise(resolve=>canvas.toBlob(resolve)),"冬夜来信.png");
      info.textContent="已生成画面，包含当前显示的照片。";
    } catch { info.textContent="画面暂时无法保存，请等照片加载完成后重试。"; }
  };
  const copy=$("copy-link");
  copy.hidden=!(location.protocol==="https:" && navigator.clipboard);
  copy.onclick=async()=>{
    try {
      const url=new URL(location.href);
      url.hash=new URLSearchParams(read()).toString();
      await navigator.clipboard.writeText(url.href);
      info.textContent="祝福链接已复制。链接只包含称呼和祝福，不带自选照片或音乐。";
    } catch { info.textContent="请允许浏览器复制链接后重试。"; }
  };
  $("save-card").onclick=async()=>{
    busy(true);
    try {
      const source=template || await fetch("./冬夜来信-双击预览.html?v=stardust-15.1").then(r=>r.text());
      const data=new URLSearchParams(read()).toString().replaceAll("&","&amp;");
      const files=(photos.length || music) ? encodeURIComponent(JSON.stringify({photos,music})) : "";
      const first=/<meta name="winter-wish" content="[^"]*">/,second=/<meta name="winter-media" content="[^"]*">/;
      if (!first.test(source) || !second.test(source)) throw new Error("Missing card template");
      const theme=$("themes").querySelector(":checked").value;
      const html=source.replace(/<meta name="winter-theme" content="[^"]*">/,'<meta name="winter-theme" content="'+theme+'">')
        .replace(first,()=>'<meta name="winter-wish" content="'+data+'">')
        .replace(second,()=>'<meta name="winter-media" content="'+files+'">');
      download(new Blob([html],{type:"text/html;charset=utf-8"}),"冬夜来信-圣诞贺卡.html");
      info.textContent="贺卡已生成。用浏览器打开 HTML 文件即可离线播放。";
    } catch { info.textContent="未能导出贺卡，请重试。"; }
    finally { busy(false); }
  };
  const video=$("record-card");
  video.hidden=!recordFormat;
  video.onclick=()=>{
    dialog.close();
    preview(card(),true);
  };
  if (params.has("wish")) {
    name.value=(params.get("to") || "").slice(0,name.maxLength);
    greeting.value=params.get("wish").slice(0,greeting.maxLength);
    return card();
  }
}
