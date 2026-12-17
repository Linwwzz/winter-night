// Use the same detector and inputs in a worker and on browsers that need the main thread.
export {detectHand} from "./hand-contours.mjs";
const assets=new URL("./",import.meta.url);
async function download(url) {
  const response=await fetch(url,{cache:"force-cache"});
  if (!response.ok) throw new Error("Hand asset unavailable");
  return response;
}

async function unpack(url) {
  const data=await (await download(url+".gz")).blob();
  // Some static hosts already decode gzip responses.
  const magic=new Uint8Array(await data.slice(0,2).arrayBuffer());
  if (magic[0]!==31 || magic[1]!==139) return data;
  return new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
}

export async function createHandModel() {
  const packed=typeof DecompressionStream==="function";
  const task=new URL("hand_landmarker.task",assets).href;
  const load=async()=>{
    const data=packed ? await unpack(task).catch(()=>download(task)) : await download(task);
    return new Uint8Array(await data.arrayBuffer());
  };
  const modelAssetBuffer=typeof ReadableStream==="function" ? new ReadableStream({
    async start(controller) {
      controller.enqueue(await load());
      controller.close();
    }
  }).getReader() : await load();
  const vision=await import("./vision.mjs");
  const wasm=await vision.FilesetResolver.forVisionTasks(new URL("wasm",assets).href);
  let binary;
  if (packed && wasm.wasmBinaryPath.endsWith("/vision_wasm_internal.wasm")) {
    const data=await unpack(wasm.wasmBinaryPath).catch(()=>null);
    if (data) {
      binary=URL.createObjectURL(data.slice(0,data.size,"application/wasm"));
      wasm.wasmBinaryPath=binary;
    }
  }
  try {
    return await vision.HandLandmarker.createFromOptions(wasm,{
      baseOptions:{modelAssetBuffer,delegate:"CPU"},
      runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.45,minTrackingConfidence:.45
    });
  } finally {
    if (binary) URL.revokeObjectURL(binary);
  }
}
