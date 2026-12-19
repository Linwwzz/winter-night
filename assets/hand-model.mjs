// Use the same detector and inputs in a worker and on browsers that need the main thread.
export {detectHand} from "./hand-contours.mjs?v=stardust-15";
const assets=new URL("./",import.meta.url);
async function download(url,track,cache="force-cache") {
  const response=await fetch(url,{cache,priority:"low"});
  if (!response.ok) throw new Error("Hand asset unavailable");
  const total=Number(response.headers.get("Content-Length"));
  if (track && total && response.body && typeof TransformStream==="function") {
    let loaded=0;
    track(0,total);
    return new Response(response.body.pipeThrough(new TransformStream({
      transform(chunk,controller) {
        loaded+=chunk.byteLength;
        track(loaded,total);
        controller.enqueue(chunk);
      }
    })));
  }
  return response;
}

async function unpack(url,track,networkReady) {
  // Persist only the two public, compressed detector assets. No user media enters this cache.
  const key=url+".gz";
  let cache,hit;
  try {
    cache=await caches.open("winter-hand-v1");
    hit=await cache.match(key);
    if (hit) {
      const data=await hit.blob();
      const file=await expand(data,url);
      track?.(data.size,data.size);
      return file;
    }
  } catch {
    // Private mode or an incomplete cached asset. Continue with a network request.
    if (hit) await cache.delete(key).catch(()=>{});
  }
  await networkReady;
  const data=await (await download(key,track,hit ? "reload" : "force-cache")).blob();
  const file=await expand(data,url);
  if (cache) cache.put(key,new Response(data)).catch(()=>{});
  return file;
}

async function expand(data,url) {
  // Some hosts decode gzip themselves. Reject HTML error pages and invalid cached files.
  const magic=new DataView(await data.slice(0,2).arrayBuffer()).getUint16(0);
  const file=magic===0x1f8b ? await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob() : data;
  const header=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  // WebAssembly magic or the two-byte padded ZIP header of the bundled MediaPipe task.
  if (header!==(url.endsWith(".wasm") ? 0x0061736d : 0x0000504b)) throw new Error("Invalid hand asset");
  return file;
}

export async function createHandModel(onProgress,networkReady) {
  const packed=typeof DecompressionStream==="function";
  if (!packed) await networkReady;
  const received=[0,0];
  let last=-1,nearEnd;
  const overlap=new Promise(resolve=>nearEnd=resolve);
  const track=i=>(bytes,size)=>{
    received[i]=Math.min(1,bytes/size);
    if (i===1 && received[i]>=.80) nearEnd();
    // The compressed runtime accounts for roughly a third of the download.
    const percent=Math.floor(66*received[0]+34*received[1]);
    if (percent!==last) onProgress?.(last=percent);
  };
  const vision=await import("./vision.mjs");
  const wasm=await vision.FilesetResolver.forVisionTasks(new URL("wasm",assets).href);
  // Leave bandwidth for photos. Overlap the tail of the runtime with the next request.
  const runtime=packed && wasm.wasmBinaryPath.endsWith("/vision_wasm_internal.wasm")
    ? unpack(wasm.wasmBinaryPath,track(1),networkReady).catch(()=>null) : null;
  const next=runtime ? Promise.all([networkReady,Promise.race([runtime,overlap])]) : networkReady;
  const task=new URL("hand_landmarker.task",assets).href;
  const load=async()=>{
    const data=packed ? await unpack(task,track(0),next).catch(()=>download(task,track(0))) : await download(task);
    return new Uint8Array(await data.arrayBuffer());
  };
  const modelAssetBuffer=typeof ReadableStream==="function" ? new ReadableStream({
    async start(controller) {
      controller.enqueue(await load());
      controller.close();
    }
  }).getReader() : await load();
  const data=await runtime;
  let binary;
  if (data) {
    binary=URL.createObjectURL(data.slice(0,data.size,"application/wasm"));
    wasm.wasmBinaryPath=binary;
  }
  try {
    return await vision.HandLandmarker.createFromOptions(wasm,{
      baseOptions:{modelAssetBuffer,delegate:"CPU"},
      runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.45,minTrackingConfidence:.45
    });
  } finally {
    if (binary) URL.revokeObjectURL(binary);
  }
}
