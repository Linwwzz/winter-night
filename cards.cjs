// Private storage for the optional local greeting service. No card is inside
// the static web root. The key is in the recipient's URL fragment, never on disk.
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const crypto=require("node:crypto");
const day=86400000,limit=32*1024*1024;
const folder=path.resolve(process.env.WINTER_CARD_DIR || path.join(os.homedir(),".winter-night","cards"));
const token=size=>crypto.randomBytes(size).toString("base64url");
const filename=id=>path.join(folder,id+".card");
let writing=false;

// Keep expiry checks independent of the clock on a visitor's phone.
async function usage() {
  let total=0;
  for(const name of await fs.readdir(folder)) {
    if(!/^[\w-]{24}\.card$/.test(name)) continue;
    const file=path.join(folder,name);
    const info=await fs.stat(file).catch(()=>null);
    if(!info?.isFile()) continue;
    if(info.mtimeMs<=Date.now()) await fs.unlink(file).catch(()=>{});
    else total+=info.size;
  }
  return total;
}

async function present(req,res,action) {
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(data,status=200)=>{
    res.writeHead(status);
    res.end(JSON.stringify(data));
  };
  if(req.method!=="POST" || req.headers["content-type"]!=="application/json" ||
     req.headers.origin!=="http://"+req.headers.host) return send({state:"denied"},403);
  if(!["create","open","revoke"].includes(action)) return send({state:"unknown"},404);
  const create=action==="create";
  if(create && writing) return send({state:"busy"});
  const max=create ? limit : 280;
  const length=Number(req.headers["content-length"]);
  if(!(length>0 && length<=max)) return send({state:"size"},413);
  if(create) writing=true;
  try {
    const chunks=[];
    for await(const chunk of req) chunks.push(chunk);
    const body=Buffer.concat(chunks),now=Date.now();
    if(create) {
      const when=Number(req.headers["x-winter-unlock"]);
      const days=Number(req.headers["x-winter-days"]);
      if(!Number.isSafeInteger(when) || when<0 || when>now+366*day || ![1,7,30].includes(days)) return send({state:"date"});
      const opens=Math.max(when,now),expires=opens+days*day;
      await fs.mkdir(folder,{recursive:true,mode:0o700});
      if(await usage()+length>384*1024*1024) return send({state:"full"});
      const id=token(18),revoke=token(24),key=crypto.randomBytes(32),iv=crypto.randomBytes(12);
      const cipher=crypto.createCipheriv("aes-256-gcm",key,iv);
      const header=Buffer.from(JSON.stringify({opens,expires,revoke})+"\n");
      cipher.setAAD(header);
      const encrypted=Buffer.concat([header,iv,cipher.update(body),cipher.final(),cipher.getAuthTag()]);
      const file=filename(id);
      await fs.writeFile(file,encrypted,{flag:"wx",mode:0o600});
      await fs.utimes(file,new Date(now),new Date(expires));
      return send({state:"created",id,key:key.toString("base64url"),revoke,opens,expires});
    }
    const {id,key,revoke}=JSON.parse(body);
    if(typeof id!=="string" || !/^[\w-]{24}$/.test(id)) return send({state:"gone"});
    const file=filename(id);
    const handle=await fs.open(file,"r");
    try {
      const start=Buffer.alloc(192);
      await handle.read(start,0,start.length,0);
      const header=start.subarray(0,start.indexOf(10)+1);
      const meta=JSON.parse(header);
      if(now>=meta.expires || action==="revoke" && revoke===meta.revoke) {
        await handle.close();
        await fs.unlink(file);
        return send({state:"gone"});
      }
      if(action==="revoke") return send({state:"denied"});
      if(typeof key!=="string" || !/^[\w-]{43}$/.test(key)) return send({state:"gone"});
      if(meta.opens>now) return send({state:"waiting",opens:meta.opens,now});
      const bytes=await handle.readFile();
      const n=header.length;
      const decipher=crypto.createDecipheriv("aes-256-gcm",Buffer.from(key,"base64url"),bytes.subarray(n,n+12));
      decipher.setAAD(header);
      decipher.setAuthTag(bytes.subarray(-16));
      const value=Buffer.concat([decipher.update(bytes.subarray(n+12,-16)),decipher.final()]);
      res.end(value);
    } finally { await handle.close(); }
  } catch (err) {
    if(!res.headersSent) send({state:create ? "error" : "gone"});
  } finally { if(create) writing=false; }
}

if(folder===__dirname || folder.startsWith(__dirname+path.sep)) throw Error("Choose a private card directory outside the web root.");
const clean=()=>usage().catch(()=>{});
clean();
setInterval(clean,3600000).unref();
module.exports=present;
