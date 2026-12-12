let model;

self.addEventListener("message",async ({data})=>{
  if (data.type==="init") {
    try {
      const vision=await import("./vision.mjs");
      const wasm=await vision.FilesetResolver.forVisionTasks("./wasm");
      model=await vision.HandLandmarker.createFromOptions(wasm,{
        baseOptions:{modelAssetPath:"./hand_landmarker.task",delegate:"CPU"},
        runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.55,minTrackingConfidence:.55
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
    image.close();
  }
});
