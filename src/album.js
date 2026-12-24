const $=id=>document.getElementById(id);

// A single transaction saves the photos and their order together.
function albumStore(files) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("winter-night",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("album");
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Album storage is blocked"));
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction("album",files ? "readwrite" : "readonly");
      const store=tx.objectStore("album");
      const action=files ? store.put(files,"photos") : store.get("photos");
      tx.oncomplete=()=>resolve(action.result);
      tx.onabort=()=>reject(tx.error);
      db.close();
    };
  });
}

async function prepare(file) {
  const src=URL.createObjectURL(file);
  const image=new Image();
  image.src=src;
  try {
    await image.decode();
    const side=Math.max(image.naturalWidth,image.naturalHeight);
    const ratio=1800/side;
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*176/side));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*176/side));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    const thumb=canvas.toDataURL("image/webp",.83);
    if (ratio>=1) return {file,thumb};
    canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    const full=await new Promise(resolve=>canvas.toBlob(blob=>resolve(blob || file),"image/webp",.92));
    return {file:full,thumb};
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function bindEditor({samples,open,apply}) {
  const dialog=$("editor"), list=$("photo-list"), info=$("edit-info");
  const add=$("add-images"), reset=$("reset-images"), save=$("save-images");
  const input=$("upload");
  let files=[], draft=[], busy=false;
  const previews=new Map();
  const ready=albumStore().then(items=>{
    if (items?.length) {
      files=items.map(item=>item instanceof Blob ? {file:item} : item);
      apply(files,true);
    }
  }).catch(()=>{}); // File previews and private windows may block storage.

  function clearPreviews() {
    previews.forEach(url=>URL.revokeObjectURL(url));
    previews.clear();
    list.replaceChildren();
  }
  function render(message="") {
    list.replaceChildren();
    const custom=draft.length>0;
    reset.disabled=busy || !custom;
    save.disabled=add.disabled=busy;
    info.textContent=message || (custom ? `共 ${draft.length} 张` : "添加照片后将替换示例");
    const sources=custom ? draft.map(({file,thumb})=>{
      if (thumb) return thumb;
      if (!previews.has(file)) previews.set(file,URL.createObjectURL(file));
      return previews.get(file);
    }) : samples.map(item=>item.preview?.data || item.src);
    sources.forEach((src,i)=>{
      const item=document.createElement("li");
      const image=new Image();
      image.loading="lazy";
      image.decoding="async";
      image.src=src;
      image.alt=`第 ${i+1} 张`;
      item.append(image);
      if(custom) {
        const caption=document.createElement("input");
        caption.placeholder="写句祝福";
        caption.maxLength=24;
        caption.setAttribute("aria-label",`第 ${i+1} 张照片的祝福`);
        caption.value=draft[i].wish || "";
        caption.oninput=()=>{draft[i].wish=caption.value;};
        const date=document.createElement("input");
        date.type="date";
        date.setAttribute("aria-label","第"+(i+1)+"张照片的日期");
        date.value=draft[i].date || "";
        date.onchange=()=>{draft[i].date=date.value;};
        item.append(caption,date);
        for (const [step,text,label] of [[-1,"←","前移"],[1,"→","后移"],[0,"×","移除"]]) {
          const button=document.createElement("button");
          button.textContent=text;
          button.setAttribute("aria-label",`${label}第 ${i+1} 张`);
          button.disabled=busy || i+step<0 || i+step>=draft.length;
          button.onclick=()=>{
            const [file]=draft.splice(i,1);
            if (step) draft.splice(i+step,0,file);
            render();
            list.children[Math.min(i+step,draft.length-1)]?.scrollIntoView({block:"nearest"});
          };
          item.append(button);
        }
      }
      list.append(item);
    });
  }

  document.querySelectorAll(".choose,.upload").forEach(button=>button.onclick=async()=>{
    open();
    await ready;
    draft=files.map(entry=>({...entry}));
    render();
    dialog.showModal();
    list.scrollTop=0;
  });
  dialog.oncancel=event=>{ if(busy) event.preventDefault(); };
  dialog.onclose=()=>{ clearPreviews(); draft=[]; };
  $("cancel-edit").onclick=()=>{ if(!busy) dialog.close(); };
  reset.onclick=()=>{ draft=[]; render("保存后将恢复示例照片"); };
  add.onclick=()=>input.click();
  input.onchange=async()=>{
    const selection=[...input.files];
    input.value="";
    if(!selection.length) return;
    busy=true;
    render("正在读取照片…");
    let errors=0;
    for (const file of selection) {
      try { draft.push(await prepare(file)); }
      catch { errors++; }
    }
    busy=false;
    render(errors ? `${errors} 张无法读取，已跳过` : "");
    list.scrollTop=list.scrollHeight;
  };
  save.onclick=async()=>{
    busy=true;
    render("正在保存…");
    let stored=true;
    try { await albumStore(draft); } catch { stored=false; }
    files=draft;
    busy=false;
    dialog.close();
    apply(files,false,stored);
  };
}
