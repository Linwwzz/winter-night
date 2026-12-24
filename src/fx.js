import gift from "../assets/gift.mp3";
import burst from "../assets/burst.mp3";
import page from "../assets/page.mp3";

const sounds={gift,burst,page};
let lastBurst=-Infinity;
export function effect(name) {
  if(!document.getElementById("fx-switch").checked || document.hidden ||
      !navigator.userActivation?.hasBeenActive || document.querySelector(".page[data-recording]")) return;
  if(name==="burst") {
    const now=performance.now();
    if(now-lastBurst<680) return;
    lastBurst=now;
  }
  const audio=new Audio(sounds[name]);
  audio.volume=name==="burst" ? .19 : .31;
  audio.play().catch(()=>{});
}
