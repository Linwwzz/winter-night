const $=id=>document.getElementById(id);
const here=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const lan=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/.test(location.hostname);
const supported=location.protocol==="http:" && (here || lan);
const date=t=>new Date(t).toLocaleString("zh-CN",{hour12:false});

async function request(action,body,headers) {
  const response=await fetch("./api/cards/"+action,{
    method:"POST",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    body,headers:{"Content-Type":"application/json",...headers},
    signal:AbortSignal.timeout(35000)
  });
  if(!response.ok) throw new Error();
  return response.json();
}

export function bindDelivery(card,busy,toggle) {
  if (!supported) return;
  const button=$("delivery"),panel=$("share-panel"),result=$("share-result");
  const status=$("delivery-status"),address=$("card-url"),create=$("create-link");
  const place=here ? "链接仅本机可用。" : "链接仅限同一局域网，传输使用 HTTP，请在可信网络中使用。";
  $("delivery-note").textContent=place+"生成后，贺卡会保存在预览电脑，需保持服务开启。拿到链接的人都可查看。";
  button.hidden=false;
  button.onclick=()=>toggle(button,panel);
  let current;
  function show(link) {
    current=link;
    result.hidden=!current;
    create.hidden=!!current;
    address.value=current ? current.url : "";
    if(current) status.textContent="可在 "+date(current.expires)+" 前查看。改好内容后，先停止原分享再生成新链接。";
  }
  // Only the sender's tab keeps its own revoke handle. It is never in the link.
  const slot="winter-sent-card";
  try {
    const saved=JSON.parse(sessionStorage.getItem(slot));
    if(saved && saved.expires>Date.now()) show(saved);
    else sessionStorage.removeItem(slot);
  } catch {}
  function save(link) {
    show(link);
    try {
      if(link) sessionStorage.setItem(slot,JSON.stringify(link));
      else sessionStorage.removeItem(slot);
    } catch {}
    panel.scrollIntoView({block:"nearest"});
  }
  create.onclick=async()=>{
    const input=$("unlock"),at=input.value ? new Date(input.value).getTime() : 0;
    if(input.validity.badInput || (input.value && (!Number.isFinite(at) || at<=Date.now()))) {
      status.textContent="请选未来时间，或清空时间立即分享。";
      return;
    }
    const body=JSON.stringify(card());
    if(new Blob([body]).size>32*1024*1024) {
      status.textContent="贺卡超过 32 MB。请减少照片、缩短音乐或直接导出文件。";
      return;
    }
    busy(true);
    status.textContent="正在封装贺卡…";
    try {
      const data=await request("create",body,{"X-Winter-Unlock":String(at),"X-Winter-Days":$("lifetime").value});
      if(data.state!=="created") {
        status.textContent=({date:"拆信时间须在一年内。",full:"预览电脑的分享空间已满。",busy:"正在处理另一封来信，请稍后再试。"})[data.state] || "创建失败，可以直接导出贺卡文件。";
        return;
      }
      const url=new URL(location.href);
      url.hash="parcel="+data.id+"."+data.key;
      save({id:data.id,revoke:data.revoke,expires:data.expires,url:url.href});
    } catch {status.textContent="无法连接本地分享服务。请用随附的预览程序打开，或直接导出贺卡。";}
    finally { busy(false); }
  };
  address.onclick=()=>address.select();
  $("share-copy").onclick=async()=>{
    address.select();
    try {
      if(navigator.clipboard) await navigator.clipboard.writeText(address.value);
      else if(!document.execCommand("copy")) throw new Error();
      status.textContent="已复制专属链接。"+place;
    } catch {status.textContent="链接已选中，请手动复制。";}
  };
  $("share-stop").onclick=async()=>{
    busy(true);
    try {
      const {id,revoke}=current;
      const reply=await request("revoke",JSON.stringify({id,revoke}));
      if(reply.state!=="gone") throw new Error();
      save(null);
      status.textContent="链接已失效。已打开的页面或对方保存的副本会保留。";
    } catch { status.textContent="尚未停止分享，请检查连接后再试。"; }
    finally {busy(false);}
  };
}

export function receiveDelivery(token,play) {
  const dialog=$("sealed"),status=$("delivery-message"),count=$("countdown"),retry=$("reload-card");
  let timer;
  const home=()=>{
    clearTimeout(timer);
    const url=new URL(location.href);
    url.hash="";
    history.replaceState(null,"",url);
    location.reload();
  };
  dialog.oncancel=e=>{e.preventDefault();home();};
  $("return-home").onclick=home;
  retry.onclick=open;
  dialog.showModal();

  function expired() {
    status.textContent="链接无效、已停止分享或已过期。";
    count.textContent="";
  }
  function countdown(ms) {
    const deadline=performance.now()+ms;
    const pad=n=>String(n).padStart(2,"0");
    function update() {
      if(!dialog.open) return;
      const seconds=Math.ceil((deadline-performance.now())/1000);
      if(seconds<=0) {open();return;}
      const days=Math.floor(seconds/86400);
      count.textContent=(days ? days+" 天 " : "")+[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(pad).join(":");
      timer=setTimeout(update,Math.min(1000,Math.max(120,deadline-performance.now())));
    }
    update();
  }
  async function open() {
    if(!supported || !/^[\w-]{24}\.[\w-]{43}$/.test(token)) {expired();return;}
    retry.hidden=true;
    count.textContent="";
    status.textContent="正在拆信…";
    try {
      const [id,key]=token.split(".");
      const card=await request("open",JSON.stringify({id,key}));
      if(!dialog.open) return;
      if(card.state==="waiting") {
        status.textContent=date(card.opens)+" 开启";
        countdown(card.opens-card.now);
      } else if(typeof card.wish==="string") {
        dialog.close();
        play(card);
      } else expired();
    } catch {
      status.textContent="连接不到贺卡，请确认预览服务正在运行。";
      retry.hidden=false;
    }
  }
  open();
}
