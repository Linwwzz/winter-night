import {classify, gestureLatch} from "./gestures.js";

const instructions = {
  tree:"握拳 · 聚成树", scatter:"张开手掌 · 散开", wreath:"伸出三指 · 花环",
  heart:"指尖比心 · 爱心", photo:"捏合 · 翻照片", close:"剪刀手 · 关闭相册",
  neutral:"手势已开启", missing:"把一只手放进画面"
};

async function startHandWorker() {
  const worker=new Worker(new URL("./assets/hand-worker.js",document.baseURI));
  let pending;
  function finish(error,result) {
    pending?.(error,result);
  }
  function send(message,transfer=[]) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(new Error("Hand worker timed out")),15000);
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
    async detect(video,now) {
      const scale=Math.min(1,384/Math.max(video.videoWidth,video.videoHeight));
      const image=await createImageBitmap(video,{
        resizeWidth:Math.max(1,Math.round(video.videoWidth*scale)),
        resizeHeight:Math.max(1,Math.round(video.videoHeight*scale))
      });
      try { return (await send({image,now},[image])).hand; }
      finally { image.close(); }
    },
    close() { worker.terminate(); }
  };
}

export function bindCamera({button,feed,video,indicator,showStatus,onGesture,orient}) {
  let modelPromise, stream, frame, serial=0, active=false, processing=false;
  const label=button.querySelector("span");

  function stop() {
    serial++;
    active=false;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track=>track.stop());
    stream=undefined;
    video.srcObject=null;
    orient(0,0);
    feed.hidden=true;
    delete document.querySelector(".page").dataset.camera;
    button.setAttribute("aria-pressed","false");
    label.textContent="开启手势";
  }

  async function createModel() {
    if (typeof Worker==="function" && typeof OffscreenCanvas==="function" && typeof createImageBitmap==="function") {
      try { return await startHandWorker(); }
      catch { /* Use the main thread in browsers that cannot initialize MediaPipe in a worker. */ }
    }
    const vision=await import("./assets/vision.mjs");
    const wasm=await vision.FilesetResolver.forVisionTasks("./assets/wasm");
    const model=await vision.HandLandmarker.createFromOptions(wasm,{
      baseOptions:{modelAssetPath:"./assets/hand_landmarker.task",delegate:"CPU"},
      runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.55,minTrackingConfidence:.55
    });
    return {
      detect:(video,now)=>model.detectForVideo(video,now).landmarks[0],
      close:()=>model.close()
    };
  }

  function useModel() {
    modelPromise ??= createModel().catch(error=>{
      modelPromise=undefined;
      throw error;
    });
    return modelPromise;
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
      showStatus("当前浏览器无法调用摄像头。请用本机预览地址或 HTTPS 打开。");
      return;
    }
    active=true;
    const request=++serial;
    label.textContent="取消开启";
    showStatus("正在等待摄像头权限。");
    try {
      const readyStream=await navigator.mediaDevices.getUserMedia({
        audio:false, video:{facingMode:"user",width:{ideal:480},height:{ideal:360},frameRate:{ideal:24,max:30}}
      });
      if (serial!==request) {
        readyStream.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=readyStream;
      video.srcObject=stream;
      await video.play();
      if (serial!==request) return;
      feed.hidden=false;
      indicator.textContent="加载手势识别";
      showStatus("摄像头已开启，正在加载手势识别。");
      const model=await useModel();
      if (serial!==request) return;
      document.querySelector(".page").dataset.camera="on";
      button.setAttribute("aria-pressed","true");
      label.textContent="关闭手势";
      showStatus("伸出一只手，保持手势片刻。");
      stream.getVideoTracks()[0].addEventListener("ended",()=>{
        stop();
        showStatus("摄像头已断开。");
      },{once:true});

      let lastCheck=0, lastVideo=-1, pose="missing";
      const accept=gestureLatch(onGesture);
      async function detect(now) {
        processing=true;
        try {
          const hand=await model.detect(video,now);
          if (serial!==request) return;
          const next=hand ? classify(hand,video.videoWidth/video.videoHeight,pose) : "missing";
          if (pose!==next || indicator.textContent==="加载手势识别") {
            indicator.textContent=instructions[next];
          }
          pose=next;
          accept(pose,now);
          if (hand) {
            const palmX=.35*hand[0].x+.65*hand[9].x;
            const palmY=.35*hand[0].y+.65*hand[9].y;
            orient(1-2*palmX,1-2*palmY);
          } else {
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
        if (!processing && video.readyState>=2 && video.currentTime!==lastVideo && now-lastCheck>=61) {
          lastCheck=now;
          lastVideo=video.currentTime;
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
