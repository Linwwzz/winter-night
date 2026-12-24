import {bindDelivery,receiveDelivery} from "./delivery.js";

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
function paint(canvas,scene,{to,wish,signature},video=false,age=2) {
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
  const playing=document.querySelector(".page").dataset.play;
  const pictures=ending ? "#keepsake" : playing ? "#play-objects img,#photo" : "#heart-photos img,#photo";
  const border=video ? Math.min(bounds.width,bounds.height)/455 : 1;
  for (const img of document.querySelectorAll(pictures)) {
    if (!img.complete || !img.naturalWidth || !img.offsetWidth) continue;
    const parent=img.parentElement,orbit=parent.classList.contains("orbit-photo"),round=!img.id && !orbit;
    if (round && (parent.style.visibility==="hidden" || parent.hasAttribute("data-picked"))) continue;
    let {x,y,width,height}=img.getBoundingClientRect();
    const inspect=img.id==="photo" ? parseFloat(getComputedStyle(img).scale) || 1 : 1;
    if (inspect>1) {
      x+=(width-width/inspect)/2;
      y+=(height-height/inspect)/2;
      width/=inspect;height/=inspect;
    }
    if (width<1 || height<1) continue;
    ctx.save();
    ctx.globalAlpha=round || orbit ? Number(parent.style.opacity || 1)*(album ? .72 : 1) : 1;
    ctx.beginPath();
    const opening=img.id==="photo" && $("album").hasAttribute("data-flight");
    const zoom=opening ? Number($("album").style.getPropertyValue("--zoom")) : 1;
    const radius=orbit ? width*.14 : opening ? parseFloat($("album").style.getPropertyValue("--round"))*zoom : 0;
    if (round) ctx.arc(x+width/2,y+height/2,width/2,0,2*Math.PI);
    else if (radius && ctx.roundRect) ctx.roundRect(x,y,width,height,radius);
    else ctx.rect(x,y,width,height);
    ctx.lineWidth=round || orbit ? 3 : 18*zoom*border;
    ctx.strokeStyle="#ffdf96";
    ctx.shadowBlur=15;
    ctx.shadowColor="#e09b4a";
    ctx.stroke();
    if (!round && !orbit) {
      ctx.lineWidth=12*zoom*border;
      ctx.strokeStyle="#b77732";
      ctx.stroke();
      ctx.lineWidth=10*zoom*border;
      ctx.strokeStyle="#ffebb7";
      ctx.stroke();
    }
    ctx.shadowBlur=0;
    ctx.clip();
    if (!round && !orbit) ctx.globalAlpha=Number($("album").style.getPropertyValue("--clarity") || 1);
    const s=inspect*Math.max(width/img.naturalWidth,height/img.naturalHeight);
    const iw=img.naturalWidth*s,ih=img.naturalHeight*s;
    if (round || orbit || opening || inspect>1) ctx.drawImage(img,x+(width-iw)/2,y+(height-ih)/2,iw,ih);
    else ctx.drawImage(img,x,y,width,height);
    ctx.restore();
  }
  ctx.restore();

  if (mode==="text") { ctx.restore();return; }
  const wide=w/h>1.1 && !album;
  const widePhoto=album && w/h>1.1 && video;
  const x=wide ? w*.055 : w*.5;
  const y=wide ? h*.445 : album && !video ? h*.872 : widePhoto ? h*.073 : h*.098;
  const size=Math.min(w*(wide ? .065 : .106),h*(album && !video || widePhoto ? .055 : .095));
  ctx.textAlign=wide ? "left" : "center";
  ctx.shadowColor="#020409";
  ctx.shadowBlur=size*.17;
  ctx.fillStyle="#ffe2af";
  ctx.font="italic "+size+"px Georgia,serif";
  if (wide) ctx.fillText("Merry",x,y);
  const base=y+(wide ? size*.97 : 0);
  ctx.fillText((wide ? "Christmas" : "Merry Christmas")+(ending ? " ♥" : ""),x,base,w*(wide ? .255 : .85));
  const line=Array.from((to ? to+" · " : "")+wish);
  const limit=wide ? 12 : widePhoto ? 40 : 18;
  const step=Math.min((wide ? .032 : .030)*h,w*(wide ? .031 : .062));
  ctx.font=.72*step+"px 'Songti SC','SimSun',serif";
  ctx.fillStyle="#fff5e3";
  if (video && to && age<1.54 && !$("wish").hidden) {
    const travel=Math.min(1,Math.max(0,(age-.87)/.67));
    const t=travel*travel*(3-2*travel);
    const rise=Math.min(1,age/.32);
    ctx.save();
    ctx.globalAlpha=rise*(1-t);
    const center=h*(.48-.10*rise-.24*t);
    const labelX=wide ? w*.57 : x,unit=Math.min(w,h);
    ctx.textAlign="center";
    ctx.font="600 "+(unit*(.05+.07*rise))+"px 'Songti SC','SimSun',serif";
    ctx.save();
    ctx.translate(labelX,center-unit*.04);
    ctx.scale(Math.min(w*.55,ctx.measureText(to).width*.77+unit*.11),unit*.16);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,"#190417f0");
    shade.addColorStop(.6,"#190417ad");
    shade.addColorStop(1,"#19041700");
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.fillStyle="#fff0b9";
    ctx.shadowBlur=10;
    ctx.lineWidth=unit*.005;
    ctx.strokeStyle="#3d1007";
    ctx.strokeText(to,labelX,center,w*.79);
    ctx.fillText(to,labelX,center,w*.79);
    ctx.restore();
  }
  if (!video || !$("wish").hidden && (!to || age>=1.54)) {
    for(let i=0;i<line.length;i+=limit) {
      ctx.fillText(line.slice(i,i+limit).join(""),x,base+step*(1.42+i/limit),w*(wide ? .25 : .86));
    }
  }
  if (ending && signature) {
    const pos=wide ? base+step*(Math.ceil(line.length/limit)+2) : h*.872;
    ctx.fillStyle="#ffe1a6";
    ctx.font="italic "+step+"px 'Kaiti SC','KaiTi',serif";
    ctx.fillText("— "+signature,x,pos,w*(wide ? .26 : .76));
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
  ["video/mp4;codecs=avc1.42E02A,mp4a.40.2","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/mp4","video/webm"]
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
  const wide=$("orientation").value==="wide",short=Number($("definition").value);
  const fps=Number($("framerate").value),long=short*16/9;
  canvas.width=wide ? long : short;
  canvas.height=wide ? short : long;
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
          message=(wide ? "横屏" : "竖屏")+short+"p 视频已生成"+(sound ? "。" : "，本次为静音视频。");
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
      delete page.dataset.landscape;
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
    page.dataset.recording=String(canvas.width);
    page.toggleAttribute("data-landscape",wide);
    page.inert=true;
    panel.hidden=false;
    $("cancel-record").onclick=cancel;
    particles.resize(true);
    stream=canvas.captureStream();
    sound=music?.record();
    if (sound) stream.addTrack(sound.track);
    recorder=new MediaRecorder(stream,{mimeType:recordFormat,videoBitsPerSecond:(short===1080 ? 12000000 : 6500000)*(fps===60 ? 1.5 : 1)});
    recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    recorder.onerror=fail;
    document.addEventListener("visibilitychange",hide);
    particles.capture((frame,now)=>{
      if (now+.8<next) return;
      if (now-next>1000/fps) next=now;
      next+=1000/fps;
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
  const sign=$("signed"),intro=$("opening-style");
  let photos=[],notes=[],music="",title="",voice="";
  const read=()=>({
    to:name.value.trim(),wish:greeting.value.trim() || greeting.placeholder,
    signature:sign.value.trim(),intro:intro.value,theme:$("themes").querySelector(":checked").value
  });
  const card=()=>({...read(),photos,notes,music,voice});
  function fill(data) {
    const text=(value,limit)=>typeof value==="string" ? value.slice(0,limit) : "";
    name.value=text(data.to,name.maxLength);
    greeting.value=text(data.wish,greeting.maxLength);
    sign.value=text(data.signature,sign.maxLength);
    intro.value=["tree","heart","gift"].includes(data.intro) ? data.intro : "tree";
    photos=[];notes=[];
    if (Array.isArray(data.photos)) data.photos.forEach((s,i)=>{
      if (typeof s!=="string" || !/^data:image\/(webp|png|jpeg);base64,/.test(s)) return;
      photos.push(s);
      notes.push(text(data.notes?.[i],24));
    });
    music=typeof data.music==="string" && /^data:audio\/[\w.+-]+;base64,/.test(data.music) ? data.music : "";
    voice=typeof data.voice==="string" && /^data:audio\/[\w.+-]+;base64,/.test(data.voice) ? data.voice : "";
    return {...card(),theme:text(data.theme,24) || read().theme};
  }
  function update(message) {
    $("photo-info").textContent=photos.length ? "贺卡照片 · "+photos.length+" 张" : "示例照片";
    $("song-info").textContent=music ? title || "贺卡音乐" : "铃儿响叮当";
    $("clear-photos").hidden=!photos.length;
    $("clear-music").hidden=!music;
    $("use-album").hidden=!library().length;
    const review=$("voice-review"),order=$("card-order");
    review.hidden=$("voice-clear").hidden=!voice;
    if(voice && review.src!==voice) review.src=voice;
    if(!voice) {review.pause();review.removeAttribute("src");}
    $("voice-name").textContent=voice ? "已附语音" : "语音祝福";
    order.hidden=photos.length===0;
    order.replaceChildren();
    photos.forEach((src,i)=>{
      const row=document.createElement("li"),img=new Image();
      img.src=src;img.alt="第"+(i+1)+"张";
      row.append(img);
      for(const step of [-1,1]){
        const btn=document.createElement("button");
        btn.type="button";
        btn.textContent=step<0 ? "←" : "→";
        btn.setAttribute("aria-label","第"+(i+1)+"张"+(step<0 ? "前移" : "后移"));
        btn.disabled=!photos[i+step];
        btn.onclick=()=>{
          for(const list of [photos,notes]) [list[i],list[i+step]]=[list[i+step],list[i]];
          update();
          order.children[i+step].scrollIntoView({block:"nearest",inline:"nearest"});
        };
        row.append(btn);
      }
      order.append(row);
    });
    info.textContent=message || defaultInfo;
  }
  function busy(value) {
    dialog.querySelectorAll("button:not(#card-order button)").forEach(button=>button.disabled=value);
    dialog.oncancel=value ? event=>event.preventDefault() : null;
  }
  async function choosePhotos(files) {
    if (!files.length) return;
    busy(true);
    const next=[],captions=[];
    for (const file of files) {
      info.textContent="正在处理照片 "+(next.length+1)+" / "+files.length;
      try { next.push(await picture(file)); captions.push(file.wish || ""); } catch { /* Keep the readable pictures. */ }
    }
    if (next.length) { photos=next;notes=captions; }
    busy(false);
    update(next.length===files.length ? "" : "有 "+(files.length-next.length)+" 张照片无法读取，已跳过。");
  }
  $("pick-photos").onclick=()=>$("card-photos").click();
  $("pick-music").onclick=()=>$("card-music").click();
  $("use-album").onclick=()=>choosePhotos(library());
  $("clear-photos").onclick=()=>{photos=[];notes=[];update();};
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
  let recorder,timeout;
  async function attachVoice(file) {
    if(!file) return;
    if(file.size>5*1024*1024) return update("请选择小于 5 MB 的录音。");
    busy(true);
    try {voice=await song(file);update();}
    catch {update("无法播放这段录音，请换一个音频文件。");}
    finally {busy(false);}
  }
  const record=$("voice-record");
  record.hidden=!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia;
  $("voice-clear").onclick=()=>{voice="";update();};
  $("voice-add").onclick=()=>$("voice-file").click();
  $("voice-file").onchange=e=>{attachVoice(e.target.files[0]);e.target.value="";};
  function stopVoice() {
    clearTimeout(timeout);
    if(recorder?.state==="recording") recorder.stop();
    recorder?.stream.getTracks().forEach(track=>track.stop());
  }
  record.onclick=async()=>{
    if(recorder) return stopVoice();
    let stream;
    $("voice-review").pause();
    busy(true);
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!dialog.open) throw new Error();
      const chunks=[];
      recorder=new MediaRecorder(stream);
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      recorder.onstop=()=>{
        stream.getTracks().forEach(track=>track.stop());
        const type=recorder.mimeType.split(";")[0];
        recorder=null;
        record.textContent="录一句";
        busy(false);
        if(dialog.open && chunks.length) attachVoice(new Blob(chunks,{type}));
      };
      recorder.start();
      record.disabled=false;
      record.textContent="停止录音";
      dialog.oncancel=null;
      info.textContent="正在录音，最长 20 秒。点击停止后可试听。";
      timeout=setTimeout(stopVoice,20000);
    } catch {
      stream?.getTracks().forEach(track=>track.stop());
      recorder=null;busy(false);update("录音未开启，请检查麦克风权限，或直接选录音。");
    }
  };
  window.addEventListener("pagehide",stopVoice);
  $("letter").onclick=()=>{
    pause();
    update();
    $("record-info").textContent=(muted() ? "已关音乐，将录制静音视频。" : "将录入贺卡音乐。")+"请保持页面在前台，实际帧率取决于设备。";
    dialog.showModal();
    dialog.scrollTop=0;
  };
  $("cancel-wish").onclick=()=>dialog.close();
  dialog.onclose=()=>{stopVoice();$("voice-review").pause();resume();};
  $("wish-form").onsubmit=e=>{
    e.preventDefault();
    dialog.close();
    preview(card());
  };
  $("poster").onclick=async()=>{
    busy(true);
    try {
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
      canvas.width=1080;canvas.height=1440;
      const {to,wish,signature}=read(),back=ctx.createLinearGradient(0,0,540,1440);
      back.addColorStop(0,"#123b3c");back.addColorStop(1,"#030815");
      ctx.fillStyle=back;ctx.fillRect(0,0,1080,1440);
      ctx.strokeStyle="#dbbc79";ctx.lineWidth=2;ctx.strokeRect(34,34,1012,1372);
      ctx.fillStyle="#ffe2ad";ctx.textAlign="center";
      ctx.font="italic 88px Georgia,serif";ctx.fillText("Merry Christmas",540,154,915);
      const img=photos.length ? new Image() : snapshot();
      if(photos.length) {img.src=photos[0];await img.decode();}
      const size=Math.min(img.width,img.height);
      const left=(img.width-size)*(photos.length ? .5 : .62);
      ctx.drawImage(img,left,(img.height-size)/2,size,size,122,212,836,836);
      ctx.strokeRect(113,203,854,854);
      ctx.font="40px SimSun,serif";ctx.fillText(to,540,1128,900);
      ctx.font="34px SimSun,serif";ctx.fillStyle="#fff7e7";
      const lines=Array.from(wish);
      for(let i=0;i<lines.length;i+=24) ctx.fillText(lines.slice(i,i+24).join(""),540,1194+52*i/24,900);
      ctx.textAlign="right";ctx.fillStyle="#e8c990";ctx.fillText(signature,955,1357,860);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      if(!blob) throw new Error();
      download(blob,"冬夜来信-圣诞海报.png");
      update("已导出 1080 × 1440 的海报。");
    } catch {update("导出失败，请等照片加载好再试。");}
    finally {busy(false);}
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
  copy.hidden=!!template || !navigator.clipboard;
  copy.onclick=async()=>{
    try {
      const url=new URL(location.href);
      url.hash=new URLSearchParams(read()).toString();
      await navigator.clipboard.writeText(url.href);
      info.textContent="文字链接已复制，含称呼、祝福、落款和样式。自选照片和音乐不会发出。";
    } catch { info.textContent="请允许浏览器复制链接后重试。"; }
  };
  $("save-card").onclick=async()=>{
    busy(true);
    try {
      const source=template || await fetch("./冬夜来信-双击预览.html?v=aurora-17.2").then(r=>r.text());
      const data=new URLSearchParams(read()).toString().replaceAll("&","&amp;");
      const files=(photos.length || music || voice) ? encodeURIComponent(JSON.stringify({photos,notes,music,voice})) : "";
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
  const button=$("video-options"),panel=$("video-panel");
  button.hidden=!recordFormat;
  function toggle(control,target) {
    const opening=target.hidden;
    for(const other of [panel,$("share-panel")]) other.hidden=true;
    for(const other of [button,$("delivery")]) other.setAttribute("aria-expanded","false");
    if(opening) {
      target.hidden=false;
      control.setAttribute("aria-expanded","true");
      target.scrollIntoView({block:"nearest"});
    }
  }
  button.onclick=()=>toggle(button,panel);
  if (!template) {
    bindDelivery(card,busy,toggle);
    if(location.hash.startsWith("#parcel=")) {
      receiveDelivery(location.hash.slice(8),data=>preview(fill(data)));
      return;
    }
  }
  video.onclick=()=>{
    dialog.close();
    preview(card(),true);
  };
  if (params.has("wish")) {
    let files;
    try { if (media) files=JSON.parse(decodeURIComponent(media)); } catch {}
    const {to,wish,signature,intro,theme}=Object.fromEntries(params);
    return fill({...files,to,wish,signature,intro,theme});
  }
}
