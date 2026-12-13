let model;

self.addEventListener("message",async ({data})=>{
  if (data.type==="init") {
    try {
      // Start the model download without blocking WASM initialization on response headers.
      const modelAssetBuffer=new ReadableStream({
        async start(controller) {
          const response=await fetch("./hand_landmarker.task",{cache:"force-cache"});
          if (!response.ok) throw new Error("Cannot load hand model");
          controller.enqueue(new Uint8Array(await response.arrayBuffer()));
          controller.close();
        }
      }).getReader();
      const vision=await import("./vision.mjs");
      const wasm=await vision.FilesetResolver.forVisionTasks("./wasm");
      model=await vision.HandLandmarker.createFromOptions(wasm,{
        baseOptions:{modelAssetBuffer,delegate:"CPU"},
        runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.45,minTrackingConfidence:.45
      });
      self.postMessage({ready:true});
    } catch (error) {
      self.postMessage({error:String(error)});
    }
    return;
  }
  const {image,now}=data;
  try {
    self.postMessage({hand:model.detectForVideo(image,now).landmarks[0]});
  } catch (error) {
    self.postMessage({error:String(error)});
  } finally {
    image.close?.();
  }
});
