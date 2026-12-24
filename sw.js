// Only the public viewer and artwork may be cached. Never cache a shared
// greeting, album, camera frame, arbitrary query string or cross-origin URL.
const root=self.registration.scope;
const prefix="winter-view-";
const name=prefix+"6d21f477b4ff";
const url=path=>new URL(path,root).href;
const shell=url("index.html"),main=url("app.js?v=aurora-17.2");
const pictures=["./assets/fir.webp","./assets/snowman.webp","./assets/duck.webp","./assets/penguin.webp","./assets/cabin.webp","./assets/ribbon.webp","./assets/lantern.webp","./assets/cocoa.webp"];
const scripts=[
  "./assets/hand-worker.js?v=aurora-17.2","./assets/wasm/vision_wasm_internal.js",
  "./assets/hand-model.mjs?v=aurora-17.2","./assets/hand-contours.mjs?v=aurora-17.2","./assets/vision.mjs","./assets/brotli-dec.mjs"
];
const assets=new Set([main,...pictures.map(url),...pictures.map(p=>url(p.replace(".webp",".avif"))),...scripts.map(url)]);
const download=url("冬夜来信-双击预览.html?v=aurora-17.2");
function standalone(page,app,pictures) {
  for (const [asset,src] of pictures) {
    if (!app.includes(asset)) throw new Error("Missing photo: "+asset);
    app=app.replaceAll(asset,src);
  }
  if (/<\/script/i.test(app)) throw new Error("Invalid inline asset");
  return page
    .replace(/<script data-warm>[\s\S]*?<\/script>/,"")
    .replace(/<script data-preview>.*?<\/script>/,"")
    .replace(/<link rel="preload" [^>]+>/,"")
    .replace("</style>","\n.top #camera,#calibrate,#forget { display:none }</style>")
    .replace(/<script defer fetchpriority="high" src="\.\/app\.js\?v=[^"]+"[^>]*><\/script>/,"")
    .replace("</body>",()=>"<script>"+app+"</script>\n</body>");
}

self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  await cache.addAll([shell,main].map(path=>new Request(path,{cache:"no-cache",priority:"low"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for (const id of await caches.keys()) if (id.startsWith(prefix) && id!==name) await caches.delete(id);
  await self.clients.claim();
})()));

async function load(cache,path) {
  const saved=await cache.match(path);
  if(saved) return saved;
  const response=await fetch(path,{priority:"low",cache:"force-cache"});
  if(response.ok && !response.redirected) await cache.put(path,response.clone()).catch(()=>{});
  return response;
}
let warming;
self.addEventListener("message",event=>{
  if(event.data!=="prepare") return;
  warming??=(async()=>{
    const cache=await caches.open(name);
    for(const file of [...scripts,...pictures]) await load(cache,url(file)).catch(()=>{});
  })().finally(()=>{warming=null;});
  event.waitUntil(warming);
});

// Assemble the downloadable file from assets already stored on this device.
// This avoids downloading a second copy of both the app and all eight photos.
async function makeFile(cache) {
  const data=await Promise.all(pictures.map(async src=>{
    const hit=await cache.match(url(src));
    if(!hit) throw new Error();
    const bytes=new Uint8Array(await hit.arrayBuffer());
    let raw="";
    for(let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return [src,"data:image/webp;base64,"+btoa(raw)];
  }));
  const page=await (await cache.match(shell)).text();
  const app=await (await cache.match(main)).text();
  return new Response(standalone(page,app,data),{headers:{"Content-Type":"text/html; charset=utf-8"}});
}

self.addEventListener("fetch",event=>{
  const {request}=event;
  if(request.method!=="GET" || !request.url.startsWith(root)) return;
  const path=request.url.slice(root.length).split("?")[0];
  if(request.mode==="navigate" && (!path || path==="index.html")) {
    event.respondWith(fetch(request).catch(()=>caches.match(shell,{cacheName:name})));
    return;
  }
  if(request.url!==download && !assets.has(request.url)) return;
  event.respondWith((async()=>{
    let cache;
    try { cache=await caches.open(name); } catch {return fetch(request);}
    if(request.url===download) return makeFile(cache).catch(()=>fetch(request));
    if(request.url.endsWith(".avif")) {
      const photo=await cache.match(request.url.replace(".avif",".webp"));
      if(photo) return photo;
    }
    const hit=await cache.match(request);
    if(hit) return hit;
    const reply=await fetch(request);
    if(reply.status===200 && !reply.redirected) {
      try { await cache.put(request,reply.clone()); } catch {}
    }
    return reply;
  })());
});
