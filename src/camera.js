import {calibration, classify, gestureTracker, handSupport, palmSize, handPair, pairTracker} from "./gestures.js";

import {pairMotion,swipeTracker} from "./motions.js";
import {coach} from "./training.js";

const instructions = {
  tree:"握拳 · 聚成树", scatter:"张开手掌 · 散开", gift:"伸出三指 · 礼盒", unbox:"单竖食指 · 开盒",
  heart:"指尖比心 · 爱心", ready:"两指再靠近一点", photo:"捏合成功 · 松开两指", close:"剪刀手 · 关闭相册",
  neutral:"已检测到手 · 保持手势", missing:"请把整只手放入画面"
};

const fingers=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];

function drawHand(ctx,hand,ratio,edges,second) {
  const canvas=ctx.canvas;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (!hand) return;
  // Use the camera aspect ratio so the overlay and video share the same letterboxing.
  const w=640,h=Math.round(w/ratio);
  if (canvas.width!==w || canvas.height!==h) {
    canvas.width=w;
    canvas.height=h;
  }
  drawSkeleton(ctx,hand,edges,w,h);
  if (second) drawSkeleton(ctx,second.hand,second.edges,w,h);
}

function drawSkeleton(ctx,hand,edges,w,h) {
  ctx.beginPath();
  for (const chain of fingers) {
    const root=hand[chain[0]];
    ctx.moveTo(root.x*w,root.y*h);
    for (let j=1;j<chain.length;j++) {
      const joint=hand[chain[j]];
      ctx.lineTo(joint.x*w,joint.y*h);
    }
  }
  ctx.lineJoin="round";
  const size=Math.max(5.5,Math.min(9,Math.hypot((hand[0].x-hand[9].x)*w,(hand[0].y-hand[9].y)*h)*.105));
  ctx.lineWidth=size;
  ctx.strokeStyle="#001421a8";
  ctx.stroke();
  ctx.lineWidth=size*.51;
  ctx.strokeStyle="#54ffe9";
  ctx.stroke();
  ctx.lineWidth=2;
  ctx.fillStyle="#aafaff";
  ctx.strokeStyle="#004c53";
  ctx.beginPath();
  edges?.forEach(point=>{
    if (!point) return;
    ctx.moveTo(point.x*w+size*.45,point.y*h);
    ctx.arc(point.x*w,point.y*h,size*.45,0,2*Math.PI);
  });
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth=size*.28;
  ctx.strokeStyle="#54200b";
  ctx.fillStyle="#ffdc72";
  ctx.beginPath();
  for (const {x,y} of hand) {
    ctx.moveTo(x*w+size,y*h);
    ctx.arc(x*w,y*h,size,0,2*Math.PI);
  }
  ctx.fill();
  ctx.stroke();
}

async function startHandWorker(onProgress) {
  const worker=window.winterHand || new Worker(new URL("./assets/hand-worker.js?v=aurora-17.4",document.baseURI));
  window.winterHand=null;
  let pending;
  function finish(error,result) {
    pending?.(error,result);
  }
  function send(message,transfer=[]) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(new Error("Hand worker timed out")),message.type==="init" ? 60000 : 4000);
      pending=(error,result)=>{
        clearTimeout(timer);
        pending=undefined;
        if (error) reject(error);
        else resolve(result);
      };
      try { worker.postMessage(message,transfer); }
      catch (error) { finish(error); }
    });
  }
  worker.onmessage=({data})=>data.percent!==undefined ? onProgress(data.percent) : finish(data.error && new Error(data.error),data);
  worker.onerror=event=>finish(new Error(event.message || "Hand worker failed"));
  try { await send({type:"init"}); }
  catch (error) { worker.terminate(); throw error; }
  return {
    worker:true,
    async detect(input,now) {
      if (input instanceof ImageData) return send({image:input,now},[input.data.buffer]);
      const scale=Math.min(1,640/Math.max(input.videoWidth,input.videoHeight));
      const image=await createImageBitmap(input,{
        resizeWidth:Math.max(1,Math.round(input.videoWidth*scale)),
        resizeHeight:Math.max(1,Math.round(input.videoHeight*scale))
      });
      try { return await send({image,now},[image]); }
      finally { image.close(); }
    },
    close() { worker.terminate(); }
  };
}

export function bindCamera({button,feed,video,indicator,showStatus,onGesture,orient,aim,meteors,canOpenGift,onReady,onPair,sweep,handFrame,playFeedback}) {
  let modelPromise, stream, frame, serial=0, active=false, processing=false;
  const label=button.querySelector("span");
  const overlay=feed.querySelector("#hand-points").getContext("2d");
  const touch=navigator.maxTouchPoints>0;
  const trainer=coach();
  const halo=document.getElementById("confirmation");
  let flashTimer;
  function signal(x,y,amount,success=false) {
    if (success) {
      clearTimeout(flashTimer);
      halo.dataset.flash="";
      flashTimer=setTimeout(()=>{ delete halo.dataset.flash; halo.hidden=true; },490);
    } else if (halo.hasAttribute("data-flash")) return;
    halo.hidden=!amount;
    if (!amount) return;
    halo.style.transform="translate3d("+x*innerWidth+"px,"+y*innerHeight+"px,0) translate(-50%,-50%)";
    halo.style.setProperty("--fill",amount+"turn");
  }
  // The display can refresh several times before the camera delivers a new frame.
  const videoFrames=typeof video.requestVideoFrameCallback==="function";
  const schedule=callback=>videoFrames ? video.requestVideoFrameCallback(callback) : requestAnimationFrame(callback);
  let context,enhance=false;
  const labels={tree:"握拳",scatter:"张开手掌",gift:"三指",unbox:"单竖食指",heart:"指尖比心",photo:"捏合",close:"剪刀手"};
  const actions=Object.keys(labels);
  const hints=document.querySelectorAll(".gestures > div");
  const lesson=document.getElementById("lesson"),calibrate=document.getElementById("calibrate");
  const forget=document.getElementById("forget"),key="winter-gestures";
  const steps=[
    ["palm","张开手掌","保持平常的距离，五指分开"],
    ["fist","握拳","四指收起，拇指轻放在外侧"],
    ["pinch","捏合","拇指、食指指尖轻触，留出指圈"],
    ["heart","指尖比心","其余三指收起，拇指和食指交叉"]
  ];
  let personal,measure,resetTrack,releaseHeart=false;
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if (saved && saved.size>=.075 && saved.size<=.5 && ["fist","pinch","heart"].every(k=>Number.isFinite(saved[k]) && Math.abs(saved[k])<=.1)) personal=saved;
  } catch {}
  function refreshCalibration() {
    forget.hidden=!personal && !trainer.learned;
    calibrate.textContent=personal ? "重新校准" : "校准手势";
    resetTrack?.();
  }
  refreshCalibration();
  function showLesson(step,progress,help) {
    const [icon,title,detail]=steps[step];
    if (lesson.dataset.step!==String(step)) {
      lesson.dataset.step=step;
      lesson.querySelector("strong").textContent=(step+1)+" / 4　"+title;
      lesson.querySelector("use").setAttribute("href","#hand-"+icon);
    }
    const label=lesson.querySelector("span");
    if (label.textContent!==(help||detail)) label.textContent=help||detail;
    lesson.querySelector("progress").value=progress;
  }
  function endLesson() {
    measure=undefined;
    lesson.hidden=true;
    refreshCalibration();
    highlight(null);
  }
  calibrate.onclick=()=>{
    if (!active) button.click();
    if (!active) return;
    onReady();
    measure=calibration();
    lesson.hidden=false;
    releaseHeart=false;
    aim(null,true);
    showLesson(0,0,button.getAttribute("aria-pressed")==="true" ? "" : "等待摄像头和手势识别就绪");
  };
  document.getElementById("end-lesson").onclick=endLesson;
  document.getElementById("gesture-toggle").addEventListener("click",()=>{ if (measure) endLesson(); });
  forget.onclick=()=>{
    trainer.clear();
    personal=undefined;
    try { localStorage.removeItem(key); } catch {}
    refreshCalibration();
    showStatus("已恢复默认手势设置。");
  };
  let download=0, highlighted;
  function progress(percent) {
    download=percent;
    if (!active || feed.hidden || button.getAttribute("aria-pressed")==="true") return;
    indicator.textContent=percent===100 ? "正在启动识别" : percent ? `加载模型 · ${percent}%` : "模型加载中";
    feed.style.setProperty("--progress",percent/100);
  }
  function highlight(action) {
    const next=hints[actions.indexOf(action)];
    if (highlighted===next) return;
    highlighted?.removeAttribute("data-seen");
    next?.setAttribute("data-seen","");
    highlighted=next;
  }

  // Use the displayed video orientation on phones, including when the screen rotates.
  function cameraFrame(view) {
    if (!touch && view===1) return video;
    context??=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
    const {videoWidth:w,videoHeight:h}=video;
    const scale=Math.min(1,(touch ? 768 : 640)/Math.max(w,h));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    const canvas=context.canvas;
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
    }
    const margin=(1-view)/2;
    // Compensate dim front cameras on the analysis copy only. Keep the
    // original aspect ratio and the user's visible feed untouched.
    if (touch && "filter" in context) {
      if (enhance && context.filter==="none") context.filter="brightness(1.3) contrast(1.04)";
      else if (!enhance && context.filter!=="none") context.filter="none";
    }
    context.drawImage(video,w*margin,h*margin,w*view,h*view,0,0,width,height);
    return context.getImageData(0,0,width,height);
  }

  function stop() {
    serial++;
    enhance=false;
    active=false;
    clearTimeout(flashTimer);
    delete halo.dataset.flash;
    halo.hidden=true;
    resetTrack=undefined;
    endLesson();
    releaseHeart=false;
    aim(null,true);
    if (videoFrames) video.cancelVideoFrameCallback(frame);
    else cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track=>track.stop());
    stream=undefined;
    video.srcObject=null;
    drawHand(overlay);
    highlight(null);
    feed.removeAttribute("data-confirmed");
    feed.style.removeProperty("--progress");
    orient(0,0);
    feed.hidden=true;
    delete document.querySelector(".page").dataset.camera;
    handFrame?.(null);
    button.setAttribute("aria-pressed","false");
    label.textContent="开启手势";
  }

  async function createModel(useWorker) {
    if (useWorker && typeof Worker==="function" && typeof OffscreenCanvas==="function" && typeof createImageBitmap==="function") {
      try { return await startHandWorker(progress); }
      catch { /* Use the main thread in browsers that cannot initialize MediaPipe in a worker. */ }
    }
    const {createHandModel,detectHand}=await import("./assets/hand-model.mjs?v=aurora-17.4");
    const model=await createHandModel(progress);
    return {
      detect:(video,now)=>detectHand(model,video,now),
      close:()=>model.close()
    };
  }

  function useModel(useWorker=true) {
    modelPromise ??= createModel(useWorker).catch(error=>{
      modelPromise=undefined;
      throw error;
    });
    return modelPromise;
  }

  // Prepare the detector after first paint. Camera access still requires the button.
  const card=document.querySelector('meta[name="winter-wish"]').content || /(?:^#|&)(?:wish|parcel)=/.test(location.hash);
  if (window.winterHand) window.winterReady=useModel().catch(()=>{});
  else if (!card && isSecureContext && location.protocol!=="file:" && navigator.mediaDevices?.getUserMedia &&
      !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType)) {
    window.winterReady=new Promise(resolve=>requestAnimationFrame(resolve)).then(()=>useModel()).catch(()=>{});
  }

  button.addEventListener("click",async ()=>{
    if (active) {
      stop();
      showStatus("手势已关闭。可用下方按钮继续体验。");
      return;
    }
    if (location.protocol==="file:") {
      showStatus("请双击同目录下的「启动摄像头预览.cmd」，再开启手势。");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showStatus(isSecureContext ? "请用 Safari 或 Chrome 打开并允许摄像头访问。" : "手机使用摄像头需要 HTTPS，请用安全网址打开。");
      return;
    }
    active=true;
    const request=++serial;
    label.textContent="取消开启";
    showStatus("正在等待摄像头权限。");
    useModel().catch(()=>{});
    try {
      const readyStream=await navigator.mediaDevices.getUserMedia({
        audio:false, video:{facingMode:"user",width:{ideal:touch ? 960 : 640},height:{ideal:touch ? 720 : 480},frameRate:{ideal:30}}
      });
      if (serial!==request) {
        readyStream.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=readyStream;
      feed.hidden=false;
      indicator.textContent="正在启动摄像头";
      video.muted=true;
      video.srcObject=stream;
      await video.play();
      if (serial!==request) return;
      progress(download);
      showStatus("正在准备手势识别，首次使用需要下载模型。");
      let model=await useModel();
      if (serial!==request) return;
      onReady();
      indicator.textContent=instructions.missing;
      feed.style.setProperty("--progress",0);
      document.querySelector(".page").dataset.camera="on";
      button.setAttribute("aria-pressed","true");
      label.textContent="关闭手势";
      showStatus(measure || playFeedback?.()?.mode==="spells" ? "" : "手靠近镜头放大，远离缩小，左右移动可转动粒子。");
      stream.getVideoTracks()[0].addEventListener("ended",()=>{
        stop();
        showStatus("摄像头已断开。");
      },{once:true});

      let lastCheck=-Infinity,latest=0,cost=0, lastRatio=0, lastFrame=0;
      let reference=0, samples=0, lastHand=0, misses=0, view=1;
      let track,pending,amount,heartSince,heartFired=false,pairs=pairTracker(),paired=false;
      let triggered,postPair=-Infinity;
      let motion=pairMotion(),swipe=swipeTracker(),notice="",until=0;
      resetTrack=()=>{
        track=gestureTracker(action=>{triggered=action;},trackPose,personal);
        motion=pairMotion();
        swipe=swipeTracker();
        until=0;
        samples=0;
        heartSince=undefined;
        heartFired=false;
      };
      function trackPose(action,value) {
        if (!labels[action]) return;
        pending=action;
        amount=value;
      }
      async function detect(now) {
        const started=performance.now();
        processing=true;
        try {
          let hand,world,edges,light,second,side;
          const ratio=video.videoWidth/video.videoHeight;
          try {
            ({hand,world,edges,light,second,side}=await model.detect(cameraFrame(view),now));
          } catch (error) {
            if (!model.worker || serial!==request) throw error;
            model.close();
            modelPromise=undefined;
            indicator.textContent="切换识别方式";
            model=await useModel(false);
            return;
          }
          if (serial!==request || document.hidden || ratio!==video.videoWidth/video.videoHeight) return;
          if (ratio!==lastRatio) {
            lastRatio=ratio;
            view=1;
            pairs=pairTracker();
            resetTrack();
          }
          // Retry a distant hand on a centre crop, still only one inference per frame.
          // Map every measured point back before measuring the palm or drawing the overlay.
          if (!hand) {
            view=++misses%4<2 ? 1 : .75;
          } else {
            misses=0;
            if (view<1) {
              const nearEdge=hand.some(p=>p.x<.04 || p.x>.96 || p.y<.04 || p.y>.96);
              const restore=p=>{
                if (!p) return;
                p.x=.5+(p.x-.5)*view;
                p.y=.5+(p.y-.5)*view;
                if (p.z!==undefined) p.z*=view;
              };
              hand.forEach(restore);
              edges?.forEach(restore);
              second?.hand.forEach(restore);
              second?.edges?.forEach(restore);
              if (nearEdge || second) view=1;
            }
          }
          const support=hand && handSupport(hand,world,edges);
          if (support) support.light=light;
          if (touch && light!=null) enhance=light<(enhance ? 56 : 35);
          if (hand || now-lastHand>110) drawHand(overlay,hand,ratio,edges,second);
          pending=triggered=null;
          const size=hand ? palmSize(hand,ratio) : 0;
        // A centre crop helps reacquire a distant hand. Restore the full
        // view once it is close enough, so either side can admit a second hand.
        if(view<1 && size>.11) view=1;
          const advice=!hand ? instructions.missing : light<38 ? "光线偏暗，请补光" : size<.075 ? "手掌靠近一点" : "";
          const pair=support && second && handPair(support,handSupport(second.hand,second.world,second.edges),ratio);
          if (measure) signal(0,0,0);
          if (measure && pair) {
            showLesson(Number(lesson.dataset.step),0,"校准时请只伸出一只手");
            return;
          }
          const duo=!measure && pairs(pair,now);
          if (duo) {
            if (duo.releasing) {
              signal(0,0,0);
              // A clap can briefly merge the two hands into one detection.
              if (playFeedback?.()?.mode==="spells") {
                handFrame?.({support,duo,now,ratio});
                const activity=playFeedback();
                feed.toggleAttribute("data-confirmed",activity.confirmed);
                feed.style.setProperty("--progress",activity.progress);
                indicator.textContent=activity.hint;
              }
              return;
            }
            handFrame?.({pair,duo,now});
            const activity=playFeedback?.();
            if(activity) signal(0,0,0);
            else signal((1+pair.x)/2,(1-pair.y)/2,duo.trigger ? 1 : duo.progress,duo.trigger);
            if (!paired) { aim(null,true); highlight(null); releaseHeart=false; }
            paired=true;
            const move=motion(pair,duo,now);
            if (duo.trigger) onGesture("pair");
            else if (move && move!=="hold") {
              onGesture(move);
              notice={toss:"抛出爱心 · 烟花",planet:"双手合拢 · 星球",explode:"快速拉开 · 星爆"}[move];
              until=now+1040;
            }
            onPair(pair,move);
            if (duo.heart) highlight("heart");
            else highlight(null);
            feed.toggleAttribute("data-confirmed",activity ? !!activity.confirmed : duo.heart);
            const remaining=3000-duo.heldMs;
            const holding=duo.heart && remaining>0 && !document.querySelector(".page[data-album]");
            feed.style.setProperty("--progress",activity ? activity.progress || 0 : holding ? duo.heldMs/3000 : duo.progress);
            indicator.textContent=activity?.hint || (holding ? "双手比心 · 再保持 "+Math.ceil(remaining/1000)+" 秒" :
              duo.heart ? "双手比心 · 爱心" : pair.heart ? "双手比心 · 请保持" : pair.forming ? "两手指尖和拇指再靠近" :
              move==="hold" ? "托住爱心 · 向上抛" : now<until ? notice : "双手拉伸或旋转");
            orient(pair.x,pair.y,duo.zoom,duo.twist,true);
            return;
          }
          if (paired) {
            paired=false;
            postPair=now;
            resetTrack();
            orient(0,0);
          }
          if (measure) {
            const {step,progress,profile}=measure(support,ratio,now);
            feed.style.setProperty("--progress",progress);
            feed.removeAttribute("data-confirmed");
            if (profile) {
              personal=profile;
              let saved=true;
              try { localStorage.setItem(key,JSON.stringify(profile)); } catch { saved=false; }
              endLesson();
              releaseHeart=true;
              showStatus(saved ? "校准完成，已保存在本机。松开比心后开始操作。" : "校准已生效。本次浏览结束后会重置。");
            } else {
              showLesson(step,progress,advice);
              indicator.textContent="校准 · "+steps[step][1];
            }
            return;
          }
          if (releaseHeart) {
            if (support && ["heart","photo","ready"].includes(classify(support.points,ratio,"heart",false,undefined,support))) {
              indicator.textContent="校准完成 · 请松手";
              return;
            }
            releaseHeart=false;
          }
          const gift=canOpenGift();
          if(support) trainer.adapt(support,ratio,now,side);
          const intent=playFeedback?.();
          const pose=track(support,ratio,now,gift,intent?.target ? "pick" : intent?.mode);
          if(support?.learn(pose)) forget.hidden=false;
          if (support && (support.tipGap>.46 || support.raw==="ready")) postPair=-Infinity;
          if (triggered==="photo" && now-postPair<420) triggered=null;
          const tip=support && trainer.tip(support,now);
          const valid=tip && !support.advice;
          handFrame?.(valid ? {support,pose,tip,now,ratio} : null);
          let activity=playFeedback?.();
          // A pose recognised by the camera is not necessarily an action in
          // this activity. Only flash a successful pinch on the locked object.
          if(activity?.confirmed!==undefined) {
            const target=activity.target;
            if(target && !activity.confirmed && valid && (pending==="photo" || triggered==="photo")) {
              signal(target.x/innerWidth,target.y/innerHeight,triggered ? 1 : amount,!!triggered);
            } else signal(0,0,0);
          } else if (valid) {
            const x=Math.max(.025,Math.min(.975,.5+(.5-tip.x)*1.55));
            const y=Math.max(.04,Math.min(.96,.5+(tip.y-.40)*1.6));
            signal(x,y,triggered ? 1 : pending && pending!==pose ? amount : 0,!!triggered);
          } else signal(0,0,0);
          if (triggered) {
            onGesture(triggered);
            activity=playFeedback?.();
          }
          const pointing=support?.pointing && !gift;
          const gust=swipe(support?.raw==="scatter" ? support.palm : null,now);
          if (gust) sweep(gust,1-2*support.palm.y);
          const selected=aim(pointing ? tip : null);
          if (pose==="heart" && support?.raw==="heart") {
            heartSince??=now;
            if (!heartFired && now-heartSince>1150) {
              meteors();
              heartFired=true;
            }
          } else if (pose!=="heart" || !hand && now-lastHand>320) {
            heartSince=undefined;
            heartFired=false;
          }
          const confirming=activity?.confirmed===undefined && pending && pending!==pose;
          const done=activity?.confirmed ?? (!!labels[pose] && !confirming && !support?.advice);
          const hint=support?.advice || (!hand && advice) || activity?.hint || (selected ? "已锁定 · 捏合打开" : pointing ? "正在瞄准照片球" :
            confirming ? labels[pending]+" · 请保持" : advice && !done ? advice :
            pose==="gift" && canOpenGift() ? "单竖食指打开礼盒" : instructions[pose]);
          highlight(activity ? null : confirming ? pending : done ? pose : null);
          feed.toggleAttribute("data-confirmed",done);
          feed.style.setProperty("--progress",activity?.progress ?? (confirming ? amount : Number(done)));
          if (indicator.textContent!==hint) indicator.textContent=hint;
          if (hand && !support.advice) {
            if (now-lastHand>850) samples=0;
            lastHand=now;
            // Set a personal reference from four stable frames, then ignore small variations.
            if (samples<4 && size>.075) {
              if (Math.abs(size-reference)>.12*reference) samples=0;
              reference+=(size-reference)/++samples;
            }
            const change=personal ? size/personal.size-1 : samples===4 ? size/reference-1 : 0;
            const zoom=1+Math.sign(change)*Math.max(0,Math.abs(change)-.07)*.85;
            const palm=support.palm;
            orient(1-2*palm.x,1-2*palm.y,Math.max(.66,Math.min(1.23,zoom)));
          } else if (now-lastHand>240) {
            orient(0,0);
          }
        } catch (error) {
          if (serial!==request) return;
          model.close();
          modelPromise=undefined;
          stop();
          showStatus("手势识别已中断，可以重新开启。");
          console.error(error);
        } finally {
          const ms=performance.now()-started;
          if (ms<180) cost+=.2*(ms-cost);
          processing=false;
          // At most one pending timestamp. Sample the newest pixels, never a queue of bitmaps.
          if (latest && serial===request && !document.hidden && video.readyState>=2 &&
              performance.now()-latest<58 && model.worker && cost<54) {
            lastCheck=latest;
            latest=0;
            void detect(lastCheck);
          } else latest=0;
        }
      }
      function loop(now) {
        if (serial!==request) return;
        frame=schedule(loop);
        // Follow actual camera frames. A fixed 61 ms interval discarded alternate 24 Hz frames.
        const interval=model.worker ? Math.max(15,Math.min(78,cost*.88)) : Math.max(28,Math.min(90,cost*1.55));
        if (!document.hidden && video.readyState>=2 && video.videoWidth && video.videoHeight && now-lastCheck>=interval) {
          if (!videoFrames) {
            const count=video.getVideoPlaybackQuality?.().totalVideoFrames;
            if (count && count===lastFrame) return;
            lastFrame=count;
          }
          if (processing) { if (videoFrames) latest=now; return; }
          lastCheck=now;
          void detect(now);
        }
      }
      frame=schedule(loop);
    } catch(error) {
      if (serial!==request) return;
      stop();
      const messages = {
        NotAllowedError:"摄像头权限未开启。可以继续使用下方按钮。",
        NotFoundError:"没有找到摄像头。可以继续使用下方按钮。",
        NotReadableError:"摄像头暂时无法读取。关闭占用摄像头的程序后可重试。"
      };
      showStatus(messages[error.name] || "手势识别加载失败。可以重新开启，或使用下方按钮。");
      if (!messages[error.name]) console.error(error);
    }
  });
  addEventListener("pagehide",stop);
  return {stop};
}
