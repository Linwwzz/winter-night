const http = require("node:http");
const {createGzip} = require("node:zlib");
const {pipeline} = require("node:stream");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFile} = require("node:child_process");
const cards = require("./cards.cjs");
const useLAN = process.argv.includes("--lan");
const host = useLAN ? findLANAddress() : "127.0.0.1";
if (!host) {
  console.error("Connect this PC to Wi-Fi or Ethernet and try again.");
  process.exit(1);
}
const port = Number(process.env.WINTER_PREVIEW_PORT || 48189);
const prefix = "/winter-night/";
const appId = "winter-night-particles-17.2";
const shouldOpen = process.argv.includes("--open");

function findLANAddress() {
  for (const [name,interfaces] of Object.entries(os.networkInterfaces())) {
    if (/vmnet|vmware|virtual|vethernet|vpn|loopback|wsl/i.test(name)) continue;
    for (const entry of interfaces) {
      if (entry.family!=="IPv4" || entry.internal) continue;
      const [first,second] = entry.address.split(".").map(Number);
      if (first===10 || (first===172 && second>=16 && second<=31) || (first===192 && second===168)) {
        return entry.address;
      }
    }
  }
}
const types = {
  ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8", ".mjs":"text/javascript; charset=utf-8",
  ".wasm":"application/wasm", ".webp":"image/webp", ".avif":"image/avif", ".task":"application/octet-stream", ".gz":"application/gzip"
};

const server = http.createServer((req,res)=>{
  let route;
  try {
    route=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  } catch { res.writeHead(400).end(); return; }
  if (route.startsWith(prefix+"api/cards/")) {
    const {port}=server.address();
    if(req.headers.host!==host+":"+port && (useLAN || req.headers.host!=="localhost:"+port)) {
      res.writeHead(403).end(); return;
    }
    cards(req,res,route.slice((prefix+"api/cards/").length)).catch(()=>res.destroy());
    return;
  }
  if (!["GET","HEAD"].includes(req.method)) { res.writeHead(405).end(); return; }
  if (route==="/") { res.writeHead(302,{Location:prefix}).end(); return; }
  if (!route.startsWith(prefix)) { res.writeHead(404).end(); return; }
  const file=path.resolve(__dirname,route.slice(prefix.length) || "index.html");
  const type=types[path.extname(file)];
  if (!file.startsWith(__dirname+path.sep) || !type) { res.writeHead(404).end(); return; }
  fs.stat(file,(error,info)=>{
    if (error || !info.isFile()) { res.writeHead(404).end(); return; }
    const gzip=type.startsWith("text/") && /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers["accept-encoding"] || "");
    if (type.startsWith("text/")) res.setHeader("Vary","Accept-Encoding");
    const tag='W/"'+info.size+'-'+info.mtimeMs+(gzip ? '-gz' : '')+'"';
    res.setHeader("ETag",tag);
    res.setHeader("Cache-Control","no-cache");
    res.setHeader("X-Preview-App",appId);
    if (req.headers["if-none-match"]===tag) { res.writeHead(304).end(); return; }
    res.setHeader("Content-Type",type);
    if (gzip) res.setHeader("Content-Encoding","gzip");
    else res.setHeader("Content-Length",info.size);
    if (req.method==="HEAD") { res.end(); return; }
    const stages=gzip ? [createGzip(),res] : [res];
    pipeline(fs.createReadStream(file),...stages,()=>{});
  });
});
const address = listenPort => `http://${host}:${listenPort}${prefix}`;
function openPreview(url) {
  console.log(url);
  if (shouldOpen) execFile("rundll32.exe",["url.dll,FileProtocolHandler",url]);
}

server.on("listening",()=>openPreview(address(server.address().port)));
server.once("error",async error=>{
  if (error.code!=="EADDRINUSE" || !shouldOpen) {
    console.error(error.message);
    process.exitCode=1;
    return;
  }
  try {
    const result=await fetch(address(port),{signal:AbortSignal.timeout(2500),redirect:"error"});
    if (result.ok && result.headers.get("X-Preview-App")===appId) {
      openPreview(address(port));
      return;
    }
  } catch {}
  server.listen(0,host);
});
server.listen(port,host);
