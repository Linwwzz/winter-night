import {createHandModel,detectHand} from "../assets/hand-model.mjs";

// Load the small runtime early and let the page signal when to start the model.
let model,percent,begin;
const networkReady=new Promise(resolve=>begin=resolve);
const ready=createHandModel(value=>{
  percent=value;
  self.postMessage({percent});
},networkReady);
ready.catch(()=>{}); // An init message may arrive after a network failure.
self.addEventListener("message",async ({data})=>{
  try {
    if (data.type==="start") { begin(); return; }
    if (data.type==="init") {
      begin();
      if (percent!==undefined) self.postMessage({percent});
      model=await ready;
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
