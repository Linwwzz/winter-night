const fs=require("node:fs");
const path=require("node:path");
const root=__dirname;
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const css=read("style.css")+"\n.top #camera,#calibrate,#forget { display:none }";
let app=read("app.js");
for (const name of ["fir","snowman","duck","penguin","cabin","ribbon","lantern","cocoa"]) {
  const asset="./assets/"+name+".webp";
  if (!app.includes(asset)) throw new Error("Missing photo: "+asset);
  const source=fs.readFileSync(path.join(root,asset)).toString("base64");
  app=app.replaceAll(asset,"data:image/webp;base64,"+source);
}
if (/<\/script/i.test(app) || /<\/style/i.test(css)) throw new Error("Invalid inline asset");
const page=read("src/page.html").replace("<!-- screen -->",()=>"<style>"+read("style.css")+"</style>");
fs.writeFileSync(path.join(root,"index.html"),page);
const html=page
  .replace(/<script data-warm>[\s\S]*?<\/script>/,"")
  .replace(/<script data-preview>.*?<\/script>/,"")
  .replace(/<link rel="preload" [^>]+>/,"")
  .replace(/<style>[\s\S]*?<\/style>/,()=>"<style>"+css+"</style>")
  .replace(/<script defer fetchpriority="high" src="\.\/app\.js\?v=[^"]+"[^>]*><\/script>/,"")
  .replace("</body>",()=>"<script>"+app+"</script>\n</body>");
fs.writeFileSync(path.join(root,"冬夜来信-双击预览.html"),html);
