// Render a music-box arrangement of Jingle Bells once, off the animation thread.
async function christmasMusic() {
  const melody=[
    "333-","333-","3512","3---","4444","4333","3223","2-5-",
    "333-","333-","3512","3---","4444","4333","5542","1---",
    "8321","8---","8321","9---","9432","0---","5542","3---",
    "8321","8---","8321","9---","9432","5555","6542","1---"
  ];
  const notes=[66,67,69,71,72,74,76,78,62,64];
  const chords={G:[43,50,59,62],C:[48,55,60,64],D:[50,57,60,66],E:[40,47,55,59],A:[45,52,57,60]};
  const harmony="GGGECGAD"+"GGGECGDG"+"GGGCCDDG"+"GGGCCDDG";
  const beat=.32, bar=4*beat, rate=24000;
  const mix=new OfflineAudioContext(2,Math.round((melody.length+1)*bar*rate),rate);
  const keys=mix.createStereoPanner(), harp=mix.createStereoPanner();
  keys.pan.value=.14;
  harp.pan.value=-.26;
  const echo=mix.createDelay(), send=mix.createGain();
  echo.delayTime.value=beat*1.5;
  send.gain.value=.15;
  keys.connect(echo).connect(send).connect(harp);
  keys.connect(mix.destination);
  harp.connect(mix.destination);
  function tone(out,note,start,volume,length,partial=1) {
    const osc=mix.createOscillator(), level=mix.createGain();
    osc.frequency.value=440*2**((note-69)/12)*partial;
    level.gain.setValueAtTime(0,start);
    level.gain.linearRampToValueAtTime(volume,start+.009);
    level.gain.exponentialRampToValueAtTime(.00001,start+length);
    osc.connect(level).connect(out);
    osc.start(start);
    osc.stop(start+length);
  }
  // Repeat the opening bar at the end so its ringing notes survive the loop.
  for (let i=0;i<=melody.length;i++) {
    const m=i%melody.length, chord=chords[harmony[m]];
    for (let j=0;j<4;j++) {
      const t=i*bar+j*beat, digit=melody[m][j];
      const bass=chord[j===3 && i%2 ? 1 : j];
      tone(harp,bass,t,j===0 ? .115 : .043,j===0 ? 2.3 : 1.3);
      tone(harp,bass,t,.021,.86,2);
      if (digit==="-") continue;
      const pitch=notes[digit], vol=j%2 ? .11 : .14;
      tone(keys,pitch,t,vol,1.85);
      tone(keys,pitch,t,vol*.28,.86,2.002);
      tone(keys,pitch,t,vol*.16,.42,4.012);
    }
  }
  return {buffer:await mix.startRendering(),bar};
}

export function bindMusic(button) {
  if (!window.AudioContext || !window.OfflineAudioContext) {
    button.hidden=true;
    return;
  }
  let enabled=true, context, started=false;
  try { enabled=localStorage.getItem("winter-music")!=="off"; } catch {}
  function update() {
    const playing=enabled && context?.state==="running";
    const label=playing ? "关闭音乐" : "开启音乐";
    button.setAttribute("aria-pressed",String(playing));
    button.setAttribute("aria-label",label);
    button.title=label+" · 铃儿响叮当";
    button.querySelector("use").setAttribute("href",playing ? "#sound-icon" : "#mute-icon");
    button.querySelector("span").textContent=playing ? "关闭" : "开启";
    if (playing && !started) {
      started=true;
      christmasMusic().then(({buffer,bar})=>{
        const song=context.createBufferSource();
        song.buffer=buffer;
        song.loop=true;
        song.loopStart=bar;
        song.connect(context.destination);
        song.start();
      }).catch(()=>{button.hidden=true;context.close();});
    }
  }
  function play(interaction=false) {
    if (!enabled || document.hidden) return;
    if (!context) {
      try { context=new AudioContext(); }
      catch { button.hidden=true; return; }
      context.onstatechange=update;
    }
    if (context.state!=="running" && (interaction || started)) context.resume().catch(update);
    update();
  }
  button.addEventListener("click",()=>{
    enabled=button.getAttribute("aria-pressed")!=="true";
    try { localStorage.setItem("winter-music",enabled ? "on" : "off"); } catch {}
    if (enabled) play(true);
    else context.suspend();
    update();
  });
  // Browsers may require a user action before sound can start.
  function unlock(event) {
    if (event.isTrusted && !button.contains(event.target) && context?.state!=="running") play(true);
  }
  document.addEventListener("click",unlock,true);
  document.addEventListener("keydown",unlock,true);
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) context?.suspend();
    else play();
  });
  play();
}
