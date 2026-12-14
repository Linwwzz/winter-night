import {classify, gestureLatch, palmSize, pinchGap} from "./gestures.js";

const instructions = {
  tree:"握拳 · 聚成树", scatter:"张开手掌 · 散开", gift:"伸出三指 · 礼盒", unbox:"单竖食指 · 开盒",
  heart:"指尖比心 · 爱心", ready:"捏合翻照片", photo:"已翻页 · 松开两指", close:"剪刀手 · 关闭相册",
  neutral:"已检测到手 · 保持手势", missing:"请把整只手放入画面"
};

const fingers=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];

function drawHand(ctx,hand,ratio) {
  const canvas=ctx.canvas;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (!hand) return;
  // Use the camera aspect ratio so the overlay and video share the same letterboxing.
  const w=640,h=Math.round(w/ratio);
  if (canvas.width!==w || canvas.height!==h) {
    canvas.width=w;
    canvas.height=h;
  }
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
  ctx.lineWidth=11;
  ctx.strokeStyle="#001421a8";
  ctx.stroke();
  ctx.lineWidth=7;
  ctx.strokeStyle="#54ffe9";
  ctx.stroke();
  ctx.lineWidth=3;
  ctx.strokeStyle="#54200b";
  ctx.fillStyle="#ffdc72";
  ctx.beginPath();
  for (const {x,y} of hand) {
    ctx.moveTo(x*w+10,y*h);
    ctx.arc(x*w,y*h,10,0,2*Math.PI);
  }
  ctx.fill();
  ctx.stroke();
}

async function startHandWorker() {
  const worker=new Worker(new URL("./assets/hand-worker.js?v=warm-2",document.baseURI));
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
  worker.onmessage=({data})=>finish(data.error && new Error(data.error),data);
  worker.onerror=event=>finish(new Error(event.message || "Hand worker failed"));
  try { await send({type:"init"}); }
  catch (error) { worker.terminate(); throw error; }
  return {
    worker:true,
    async detect(input,now) {
      if (input instanceof ImageData) return (await send({image:input,now},[input.data.buffer])).hand;
      const scale=Math.min(1,640/Math.max(input.videoWidth,input.videoHeight));
      const image=await createImageBitmap(input,{
        resizeWidth:Math.max(1,Math.round(input.videoWidth*scale)),
        resizeHeight:Math.max(1,Math.round(input.videoHeight*scale))
      });
      try { return (await send({image,now},[image])).hand; }
      finally { image.close(); }
    },
    close() { worker.terminate(); }
  };
}

export function bindCamera({button,feed,video,indicator,showStatus,onGesture,orient,canOpenGift}) {
  let modelPromise, stream, frame, serial=0, active=false, processing=false;
  const label=button.querySelector("span");
  const overlay=feed.querySelector("#hand-points").getContext("2d");
  const touch=navigator.maxTouchPoints>0;
  const context=touch && document.createElement("canvas").getContext("2d",{willReadFrequently:true});

  // Use the displayed video orientation on phones, including when the screen rotates.
  function cameraFrame() {
    if (!context) return video;
    const {videoWidth:w,videoHeight:h}=video;
    const scale=Math.min(1,640/Math.max(w,h));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    const canvas=context.canvas;
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
    }
    context.drawImage(video,0,0,width,height);
    return context.getImageData(0,0,width,height);
  }

  function stop() {
    serial++;
    active=false;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track=>track.stop());
    stream=undefined;
    video.srcObject=null;
    drawHand(overlay);
    orient(0,0);
    feed.hidden=true;
    delete document.querySelector(".page").dataset.camera;
    button.setAttribute("aria-pressed","false");
    label.textContent="开启手势";
  }

  async function createModel(useWorker) {
    if (useWorker && typeof Worker==="function" && typeof OffscreenCanvas==="function" && typeof createImageBitmap==="function") {
      try { return await startHandWorker(); }
      catch { /* Use the main thread in browsers that cannot initialize MediaPipe in a worker. */ }
    }
    // Start WASM and the model together even when the browser cannot run a worker.
    async function downloadModel() {
      const response=await fetch("./assets/hand_landmarker.task",{cache:"force-cache"});
      if (!response.ok) throw new Error("Cannot load hand model");
      return new Uint8Array(await response.arrayBuffer());
    }
    const modelAssetBuffer=typeof ReadableStream==="function" ? new ReadableStream({
      async start(controller) {
        controller.enqueue(await downloadModel());
        controller.close();
      }
    }).getReader() : await downloadModel();
    const vision=await import("./assets/vision.mjs");
    const wasm=await vision.FilesetResolver.forVisionTasks("./assets/wasm");
    const model=await vision.HandLandmarker.createFromOptions(wasm,{
      baseOptions:{modelAssetBuffer,delegate:"CPU"},
      runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.45,minTrackingConfidence:.45
    });
    return {
      detect:(video,now)=>model.detectForVideo(video,now).landmarks[0],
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
  if (isSecureContext && location.protocol!=="file:" && navigator.mediaDevices?.getUserMedia &&
      !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType)) {
    requestAnimationFrame(()=>useModel().catch(()=>{}));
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
        audio:false, video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}}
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
      indicator.textContent="模型加载中";
      showStatus("正在准备手势识别，首次使用需要下载模型。");
      let model=await useModel();
      if (serial!==request) return;
      document.querySelector(".page").dataset.camera="on";
      button.setAttribute("aria-pressed","true");
      label.textContent="关闭手势";
      showStatus("手靠近镜头放大，远离缩小，左右移动可转动粒子。");
      stream.getVideoTracks()[0].addEventListener("ended",()=>{
        stop();
        showStatus("摄像头已断开。");
      },{once:true});

      let lastCheck=0, pose="missing";
      let reference=0, samples=0, lastHand=0;
      const accept=gestureLatch(onGesture);
      async function detect(now) {
        processing=true;
        try {
          let hand;
          try {
            hand=await model.detect(cameraFrame(),now);
          } catch (error) {
            if (!model.worker || serial!==request) throw error;
            model.close();
            modelPromise=undefined;
            indicator.textContent="切换识别方式";
            model=await useModel(false);
            return;
          }
          if (serial!==request) return;
          const ratio=video.videoWidth/video.videoHeight;
          drawHand(overlay,hand,ratio);
          const gap=hand ? pinchGap(hand,ratio) : undefined;
          const next=hand ? classify(hand,ratio,pose,canOpenGift(),gap) : "missing";
          pose=accept(next,now,gap);
          const hint=pose==="gift" && canOpenGift() ? "单竖食指打开礼盒" : instructions[pose];
          if (indicator.textContent!==hint) indicator.textContent=hint;
          if (hand) {
            const size=palmSize(hand,ratio);
            if (now-lastHand>850) samples=0;
            lastHand=now;
            // Set a personal reference from four stable frames, then ignore small variations.
            if (samples<4 && size>.075) {
              if (Math.abs(size-reference)>.12*reference) samples=0;
              reference+=(size-reference)/++samples;
            }
            const change=samples===4 ? size/reference-1 : 0;
            const zoom=1+Math.sign(change)*Math.max(0,Math.abs(change)-.07)*.85;
            const palmX=.35*hand[0].x+.65*hand[9].x;
            const palmY=.35*hand[0].y+.65*hand[9].y;
            orient(1-2*palmX,1-2*palmY,Math.max(.66,Math.min(1.23,zoom)));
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
          processing=false;
        }
      }
      function loop(now) {
        if (serial!==request) return;
        if (!processing && video.readyState>=2 && video.videoWidth && video.videoHeight && now-lastCheck>=61) {
          lastCheck=now;
          void detect(now);
        }
        frame=requestAnimationFrame(loop);
      }
      frame=requestAnimationFrame(loop);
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
}
