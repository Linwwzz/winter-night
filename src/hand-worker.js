import {createHandModel,detectHand} from "../assets/hand-model.mjs";

let model;
self.addEventListener("message",async ({data})=>{
  try {
    if (data.type==="init") {
      model=await createHandModel(percent=>self.postMessage({percent}));
      self.postMessage({ready:true});
    } else {
      self.postMessage(detectHand(model,data.image,data.now));
    }
  } catch (error) {
    self.postMessage({error:String(error)});
  } finally {
    data.image?.close?.();
  }
});
