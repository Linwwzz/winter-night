let model;

self.addEventListener("message",async ({data})=>{
  if (data.type==="init") {
    try {
      const [vision,response]=await Promise.all([
        import("./vision.mjs"),fetch("./hand_landmarker.task")
      ]);
      if (!response.ok) throw new Error("Cannot load hand model");
      const wasm=await vision.FilesetResolver.forVisionTasks("./wasm");
      model=await vision.HandLandmarker.createFromOptions(wasm,{
        baseOptions:{modelAssetBuffer:response.body?.getReader() ?? new Uint8Array(await response.arrayBuffer()),delegate:"CPU"},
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
