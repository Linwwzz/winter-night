const fs=require("node:fs");
const path=require("node:path");
const root=__dirname;
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const samples=["fir","snowman","duck","penguin","cabin","ribbon","lantern","cocoa"].map(name=>"./assets/"+name+".webp");

// Use the same pristine, public template in a file build and a disconnected viewer.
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

const css=read("style.css"),app=read("app.js");
if (/<\/style/i.test(css)) throw new Error("Invalid stylesheet");
const page=read("src/page.html").replace("<!-- screen -->",()=>"<style>"+css+"</style>");
fs.writeFileSync(path.join(root,"index.html"),page);
const pictures=samples.map(src=>[src,"data:image/webp;base64,"+fs.readFileSync(path.join(root,src)).toString("base64")]);
const html=standalone(page,app,pictures);
const worker=read("src/offline.js")
  .replace("/* BUILD_TEMPLATE */",()=>standalone.toString())
  .replace("/* BUILD_PHOTOS */",()=>JSON.stringify(samples).slice(1,-1));
const build=require("node:crypto").createHash("sha256").update(html).update(worker).update(read("assets/hand-worker.js")).digest("hex").slice(0,12);
fs.writeFileSync(path.join(root,"sw.js"),worker.replace("BUILD_ID",build));
fs.writeFileSync(path.join(root,"冬夜来信-双击预览.html"),html);
