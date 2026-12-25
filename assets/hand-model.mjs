// Use the same detector and inputs in a worker and on browsers that need the main thread.
export {detectHand} from "./hand-contours.mjs?v=aurora-17.4";
const assets=new URL("./",import.meta.url);
async function download(url,track,cache="force-cache") {
  let response;
  try {
    response=await fetch(url,{cache,priority:"high"});
    if(response.status>=500) throw new Error("Temporary service failure");
  } catch(error) {
    if(navigator.onLine===false) throw error;
    await new Promise(resolve=>setTimeout(resolve,250));
    response=await fetch(url,{cache:"reload",priority:"high"});
  }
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
  // Persist only public detector assets. No user media enters this cache.
  const isModel=url.endsWith(".task");
  const key=url+".packed.gz";
  let cache,hit,cachedKey=key;
  try {
    cache=await caches.open("winter-hand-v1");
    hit=await cache.match(key);
    // Keep the model and runtime saved by earlier viewers.
    if (!hit) {
      cachedKey=url+".gz";
      hit=await cache.match(cachedKey);
    }
    if (hit) {
      const data=await hit.blob();
      const file=await expand(data,url);
      track?.(data.size,data.size);
      return file;
    }
  } catch {
    // Private mode or an incomplete cached asset. Continue with a network request.
    if (hit) await cache.delete(cachedKey).catch(()=>{});
  }
  await networkReady;
  for (const path of isModel ? [key] : [key,url+".gz"]) {
    try {
      const data=await (await download(path,track,hit ? "reload" : "force-cache")).blob();
      const file=await expand(data,url);
      // Keep the ready-to-compile bytes for a warm visit. The browser can
      // then create the detector without booting a second WebAssembly module.
      if (cache) cache.put(path,new Response(isModel ? data : file)).catch(()=>{});
      return file;
    } catch (error) {
      if (isModel || path!==key) throw error;
    }
  }
}

// WNT1 stores 8-bit palm and 9-bit landmark indices. Put the half-precision
// weights back into the model layout before handing it to MediaPipe.
function restoreWeights(bytes) {
  const words=new Uint32Array(bytes.buffer),halves=new Uint16Array(bytes.buffer);
  const end=8+words[1];
  if (end<16 || end>bytes.length) throw new Error("Invalid task length");
  for (let p=Math.ceil(end/4)*4;p<bytes.length;) {
    const offset=8+words[p/4],count=words[p/4+1],levels=words[p/4+2];
    const values=(p+12)/2,indices=p+12+levels*2,low=indices+count;
    const next=low+(levels===512 ? Math.ceil(count/8) : 0);
    if ((levels!==256 && levels!==512) || !count || offset%2 || offset+2*count>end || next>bytes.length)
      throw new Error("Invalid weight range");
    for (let i=0;i<count;i++) {
      let index=bytes[indices+i];
      if (levels===512) index=2*index+((bytes[low+(i>>3)]>>(i&7))&1);
      halves[offset/2+i]=halves[values+index];
    }
    p=Math.ceil(next/4)*4;
  }
  return bytes.subarray(8,end);
}

async function expand(data,url) {
  // Some hosts decode gzip themselves. Reject HTML error pages and invalid cached files.
  const magic=new DataView(await data.slice(0,2).arrayBuffer()).getUint16(0);
  const file=magic===0x1f8b ? await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob() : data;
  const header=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  if (url.endsWith(".wasm") && header===0x0061736d) return file;
  // WNB1 bundles a small Brotli reader and the lossless vision runtime in
  // one cacheable response. Older browsers may fall back to the gzip asset.
  if (url.endsWith(".wasm") && header===0x574e4231) {
    const bytes=new Uint8Array(await file.arrayBuffer());
    const offset=8+new DataView(bytes.buffer).getUint32(4,true);
    const {default:init,decompress}=await import("./brotli-dec.mjs");
    await init({module_or_path:bytes.subarray(8,offset)});
    const decoded=decompress(bytes.subarray(offset));
    if (decoded.byteLength!==9574032 || new DataView(decoded.buffer,decoded.byteOffset).getUint32(0)!==0x0061736d)
      throw new Error("Invalid vision runtime");
    return new Blob([decoded]);
  }
  if (url.endsWith(".task")) {
    const bytes=new Uint8Array(await file.arrayBuffer());
    const task=header===0x574e5431 ? restoreWeights(bytes) : bytes;
    if (task.length>6 && new DataView(task.buffer,task.byteOffset).getUint32(2)===0x504b0304) return task;
  }
  throw new Error("Invalid hand asset");
}

export async function createHandModel(onProgress,networkReady) {
  const packed=typeof DecompressionStream==="function";
  if (!packed) await networkReady;
  const received=[0,0];
  let last=-1;
  const track=i=>(bytes,size)=>{
    received[i]=Math.min(1,bytes/size);
    // Both compressed files now contribute roughly half the transfer.
    const percent=Math.floor(60*received[0]+40*received[1]);
    if (percent!==last) onProgress?.(last=percent);
  };
  const vision=await import("./vision.mjs");
  const wasm=await vision.FilesetResolver.forVisionTasks(new URL("wasm",assets).href);
  // Start the runtime at low priority. Let the model join as soon as the page has arrived.
  const runtime=packed && wasm.wasmBinaryPath.endsWith("/vision_wasm_internal.wasm")
    ? unpack(wasm.wasmBinaryPath,track(1)).catch(()=>null) : null;
  const task=new URL("hand_landmarker.task",assets).href;
  const load=async()=>{
    if (packed) {
      try { return await unpack(task,track(0),networkReady); }
      catch { /* Fall back to the uncompressed model. */ }
    }
    return new Uint8Array(await (await download(task,track(0))).arrayBuffer());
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
