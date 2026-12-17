const $=id=>document.getElementById(id);
// The file build is self-contained. Keep its pristine markup before it contains
// any photos from the local album, text fields or live camera state.
const template=location.protocol==="file:" ? "<!doctype html>\n"+document.documentElement.outerHTML : null;

function download(blob,name) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

// Draw only the artwork. Never sample the video, the hand overlay or controls.
function photograph(scene,to,message) {
  const canvas=document.createElement("canvas");
  const w=canvas.width=scene.width,h=canvas.height=scene.height;
  const ctx=canvas.getContext("2d");
  const album=!$("album").hidden;
  const mode=album ? "scatter" : document.querySelector(".page").dataset.mode;
  const color={tree:"#06302c",scatter:"#0b1429",gift:"#410616",heart:"#641332"}[mode];
  const background=ctx.createRadialGradient(.57*w,.48*h,0,.57*w,.48*h,Math.max(w,h)*.67);
  background.addColorStop(0,color);
  background.addColorStop(1,"#02050c");
  ctx.fillStyle=background;
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(scene,0,0);
  const scale=w/scene.clientWidth;
  ctx.save();
  ctx.scale(scale,scale);
  for (const img of document.querySelectorAll("#heart-photos img,#photo")) {
    if (!img.naturalWidth || !img.offsetWidth) continue;
    const round=img.id!=="photo",parent=img.parentElement;
    if (round && parent.style.visibility==="hidden") continue;
    const {x,y,width,height}=img.getBoundingClientRect();
    ctx.save();
    ctx.globalAlpha=round ? Number(parent.style.opacity)*(album ? .72 : 1) : 1;
    ctx.beginPath();
    if (round) ctx.arc(x+width/2,y+height/2,width/2,0,2*Math.PI);
    else ctx.rect(x,y,width,height);
    ctx.lineWidth=round ? 3 : 18;
    ctx.strokeStyle="#ffdf96";
    ctx.shadowBlur=15;
    ctx.shadowColor="#e09b4a";
    ctx.stroke();
    ctx.clip();
    const s=Math.max(width/img.naturalWidth,height/img.naturalHeight);
    const iw=img.naturalWidth*s,ih=img.naturalHeight*s;
    ctx.drawImage(img,x+(width-iw)/2,y+(height-ih)/2,iw,ih);
    ctx.restore();
  }
  ctx.restore();

  const wide=w/h>1.1 && !album;
  const x=wide ? w*.055 : w*.5;
  const y=wide ? h*.445 : album ? h*.872 : h*.098;
  const size=Math.min(w*(wide ? .065 : .106),h*(album ? .055 : .095));
  ctx.textAlign=wide ? "left" : "center";
  ctx.shadowColor="#020409";
  ctx.shadowBlur=size*.17;
  ctx.fillStyle="#ffe2af";
  ctx.font="italic "+size+"px Georgia,serif";
  if (wide) ctx.fillText("Merry",x,y);
  const base=y+(wide ? size*.97 : 0);
  ctx.fillText(wide ? "Christmas" : "Merry Christmas",x,base,w*(wide ? .255 : .85));
  const line=Array.from((to ? to+" · " : "")+message);
  const limit=wide ? 12 : 18;
  const step=Math.min((wide ? .032 : .030)*h,w*(wide ? .031 : .062));
  ctx.font=.68*step+"px 'Songti SC','SimSun',serif";
  ctx.fillStyle="#fff5e3";
  for(let i=0;i<line.length;i+=limit) {
    ctx.fillText(line.slice(i,i+limit).join(""),x,base+step*(1.42+i/limit),w*(wide ? .25 : .86));
  }
  return new Promise(resolve=>canvas.toBlob(resolve));
}

export function bindLetter({snapshot,pause,resume,preview}) {
  const dialog=$("stationery"),info=$("wish-info"),defaultInfo=info.textContent;
  const name=$("to"),greeting=$("greeting");
  const embedded=document.querySelector('meta[name="winter-wish"]').content;
  const params=new URLSearchParams(embedded || location.hash.slice(1));
  const read=()=>({to:name.value.trim(),wish:greeting.value.trim() || greeting.placeholder});
  function display() {
    const {to,wish}=read();
    $("recipient").textContent=to;
    $("blessing").textContent=wish;
    $("wish").hidden=false;
  }
  $("letter").onclick=()=>{
    pause();
    info.textContent=defaultInfo;
    dialog.showModal();
  };
  $("cancel-wish").onclick=()=>dialog.close();
  dialog.onclose=resume;
  $("wish-form").onsubmit=e=>{
    e.preventDefault();
    display();
    preview();
    dialog.close();
  };
  $("save-scene").onclick=async()=>{
    const {to,wish}=read();
    try {
      download(await photograph(snapshot(),to,wish),"冬夜来信.png");
      info.textContent="已生成画面，包含当前显示的照片。";
    } catch { info.textContent="画面暂时无法保存，请等照片加载完成后重试。"; }
  };
  const save=$("save-card");
  const link=location.protocol==="https:" && navigator.clipboard;
  if (link) save.textContent="复制链接";
  save.onclick=async()=>{
    save.disabled=true;
    const data=new URLSearchParams(read()).toString();
    try {
      if (link) {
        const url=new URL(location.href);
        url.hash=data;
        await navigator.clipboard.writeText(url.href);
        info.textContent="贺卡链接已复制，链接只包含收信人和祝福。";
      } else {
        const source=template || await fetch("./冬夜来信-双击预览.html").then(r=>r.text());
        const marker=/<meta name="winter-wish" content="[^"]*">/;
        if (!marker.test(source)) throw new Error("Missing card template");
        const html=source.replace(marker,'<meta name="winter-wish" content="'+data+'">');
        download(new Blob([html],{type:"text/html;charset=utf-8"}),"冬夜来信-圣诞贺卡.html");
        info.textContent="贺卡已生成。用浏览器打开 HTML 文件即可播放，内含示例照片。";
      }
    } catch { info.textContent=link ? "请允许浏览器复制链接后重试。" : "未能导出贺卡，请重试。"; }
    finally { save.disabled=false; }
  };
  if (params.has("wish")) {
    name.value=(params.get("to") || "").slice(0,name.maxLength);
    greeting.value=params.get("wish").slice(0,greeting.maxLength);
    display();
    return true;
  }
  return false;
}
