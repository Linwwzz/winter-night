let model, detect;

self.addEventListener("message",async ({data})=>{
  if (data.type==="init") {
    try {
      const {createHandModel,detectHand}=await import("./hand-model.mjs?v=contours-9");
      model=await createHandModel();
      detect=detectHand;
      self.postMessage({ready:true});
    } catch (error) {
      self.postMessage({error:String(error)});
    }
    return;
  }
  const {image,now}=data;
  try {
    self.postMessage(detect(model,image,now));
  } catch (error) {
    self.postMessage({error:String(error)});
  } finally {
    image.close?.();
  }
});
