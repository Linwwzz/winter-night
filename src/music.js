// Render the arrangement once, off the animation thread.
async function christmasMusic() {
  const melody=[
    "333-","333-","3512","3---","4444","4333","3223","2-5-",
    "333-","333-","3512","3---","4444","4333","5542","1---",
    "8321","8---","8321","9---","9432","0---","5542","3---",
    "8321","8---","8321","9---","9432","5555","6542","1---"
  ];
  const notes=[64,65,67,69,70,72,74,76,60,62];
  // F, F/A, Dm7, Bb, Gm7 and C7, voiced below the melody.
  const chords={F:[41,48,57,60],A:[45,53,57,60],D:[38,45,53,60],
    B:[46,53,58,62],G:[43,50,58,65],C:[48,55,58,64]};
  const harmony="FAFDBAGC"+"FAFDBACF"+"FAFBBCCF"+"FDFBBCCF";
  // Short replies in the pauses between vocal phrases.
  const replies={3:[62,65],11:[65,67],15:[72,69,65],17:[69,67,65],
    19:[65,70],21:[67,70],25:[65,69,72],27:[70,69,65],31:[60,65,67]};
  const bpm=105, rate=24000, overlap=3;
  const beat=Math.round(rate*30/bpm)/rate, bar=4*beat;
  const mix=new OfflineAudioContext(2,Math.round((melody.length+overlap)*bar*rate),rate);
  const felt=mix.createPeriodicWave(new Float32Array(6),new Float32Array([0,1,.23,.105,.035,.014]));
  const room=mix.createConvolver();
  const tail=mix.createBuffer(2,Math.round(1.2*rate),rate);
  for (let channel=0;channel<2;channel++) {
    const data=tail.getChannelData(channel);
    for (let i=0;i<data.length;i++) {
      const t=i/rate-.024;
      if (t>0) data[i]=(Math.random()*2-1)*.012*Math.exp(-5.4*t);
    }
  }
  room.normalize=false;
  room.buffer=tail;
  room.connect(mix.destination);
  function instrument(pan) {
    const out=mix.createStereoPanner();
    out.pan.value=pan;
    out.connect(room);
    out.connect(mix.destination);
    return out;
  }
  const keys=instrument(.08), harp=instrument(-.28), bells=instrument(.31);
  function tone(out,note,start,volume,length,attack=.019,wave) {
    // Scale the original 350 ms eighth-note releases without changing pitch or attack.
    length*=beat/.35;
    const osc=mix.createOscillator(), level=mix.createGain();
    if (wave) osc.setPeriodicWave(wave);
    osc.frequency.value=440*2**((note-69)/12);
    level.gain.setValueAtTime(0,start);
    level.gain.linearRampToValueAtTime(volume,start+attack);
    level.gain.exponentialRampToValueAtTime(volume*.22,start+length*.53);
    level.gain.exponentialRampToValueAtTime(.000001,start+length);
    osc.connect(level).connect(out);
    osc.start(start);
    osc.stop(start+length);
  }
  // Replay the opening phrase beyond the seam so all releases and room tails match.
  for (let i=0;i<melody.length+overlap;i++) {
    const m=i%melody.length, chord=chords[harmony[m]];
    const barStart=i*bar;
    tone(harp,chord[0],barStart,.076,2.04,.034,felt);
    tone(bells,chord[2]-.035,barStart,.013,2.20,.32);
    tone(harp,chord[3]+.032,barStart+.05,.011,2.12,.36);
    replies[m]?.forEach((pitch,k)=>{
      const t=barStart+beat*(1.55+.83*k);
      tone(harp,pitch,t,.033-.004*k,.97,.016,felt);
      tone(bells,pitch+12,t+.014,.006,.69);
    });
    for (let j=0;j<4;j++) {
      const t=barStart+(j+(j%2 ? .05 : 0))*beat, digit=melody[m][j];
      if (j>0) {
        const string=chord[j===3 && m%2===0 ? 1 : j];
        tone(harp,string,t+.012,j===2 ? .038 : .028,1.12,.023,felt);
      }
      if (digit==="-") continue;
      const pitch=notes[digit], held=melody[m][j+1]==="-";
      const vol=[.095,.075,.089,.071][j]*(m>=16 ? .93 : 1);
      tone(keys,pitch,t,vol,held ? 1.85 : .92,.016,felt);
      tone(keys,pitch+12.01,t,vol*.21,.39,.011);
      tone(bells,pitch+.045,t+.012,vol*.21,held ? 1.78 : .84,.032);
      if (held || (j===0 && m%4===0)) {
        tone(bells,pitch+12.02,t+.023,vol*.14,1.18,.014);
        tone(bells,pitch+24.05,t+.023,vol*.024,.42,.014);
      }
    }
  }
  return {buffer:await mix.startRendering(),loopStart:overlap*bar,bar};
}

export function bindMusic(button) {
  if (!window.AudioContext || !window.OfflineAudioContext) {
    button.hidden=true;
    return;
  }
  let enabled=true, context, output, pauseTimer, started=false;
  let origin,barLength,source,arrangement,custom="",player,analyser,spectrum;
  let generation=0,energy=.075,accent=0;
  const volume=document.getElementById("volume");
  try {volume.value=localStorage.getItem("winter-volume") ?? 75;} catch {}
  function adjust() {
    document.getElementById("volume-label").textContent=volume.value+"%";
    if(output && enabled) output.gain.setTargetAtTime(volume.value/100,context.currentTime,.045);
  }
  adjust();
  volume.oninput=()=>{adjust();try{localStorage.setItem("winter-volume",volume.value);}catch{}};
  try { enabled=localStorage.getItem("winter-music")!=="off"; } catch {}
  function update() {
    const playing=enabled && context?.state==="running";
    const label=playing ? "关闭音乐" : "开启音乐";
    button.setAttribute("aria-pressed",String(playing));
    button.setAttribute("aria-label",label);
    button.title=label+(custom ? " · 贺卡音乐" : " · 铃儿响叮当（轻柔电钢琴版）");
    button.querySelector("use").setAttribute("href",playing ? "#sound-icon" : "#mute-icon");
    button.querySelector(".long-label").textContent=playing ? "关闭" : "开启";
    if (playing && !started) {
      started=true;
      const current=generation;
      if (custom) {
        player=new Audio(custom);
        player.loop=true;
        player.volume=.65;
        analyser=context.createAnalyser();
        analyser.fftSize=512;
        analyser.smoothingTimeConstant=.4;
        spectrum=new Uint8Array(analyser.frequencyBinCount);
        source=context.createMediaElementSource(player);
        source.connect(analyser).connect(output);
        player.play().catch(()=>{ if (generation===current) select(""); });
        return;
      }
      arrangement??=christmasMusic();
      arrangement.then(({buffer,loopStart,bar})=>{
        if (generation!==current) return;
        const song=context.createBufferSource();
        source=song;
        song.buffer=buffer;
        song.loop=true;
        song.loopStart=loopStart;
        song.connect(output);
        origin=context.currentTime;
        barLength=bar;
        song.start(origin);
      }).catch(()=>{if (generation===current) {button.hidden=true;context.close();}});
    }
  }
  function play(interaction=false) {
    if (!enabled || document.hidden) return;
    clearTimeout(pauseTimer);
    if (!context) {
      try { context=new AudioContext(); }
      catch { button.hidden=true; return; }
      output=context.createGain();
      output.connect(context.destination);
      context.onstatechange=update;
    }
    adjust();
    if (context.state!=="running" && (interaction || started)) context.resume().catch(update);
    if (player?.paused) player.play().catch(()=>{});
    update();
  }
  function select(src="") {
    generation++;
    if (player) { player.pause(); player.removeAttribute("src"); player.load(); }
    source?.stop?.();
    source?.disconnect();
    analyser?.disconnect();
    source=analyser=player=spectrum=origin=barLength=undefined;
    custom=src;
    started=false;
    energy=.075;
    accent=0;
    play(true);
    update();
  }
  button.addEventListener("click",()=>{
    enabled=button.getAttribute("aria-pressed")!=="true";
    try { localStorage.setItem("winter-music",enabled ? "on" : "off"); } catch {}
    if (enabled) play(true);
    else {
      output.gain.setTargetAtTime(0,context.currentTime,.024);
      pauseTimer=setTimeout(()=>{ player?.pause(); context.suspend(); },150);
    }
    update();
  });
  // Browsers may require a user action before sound can start.
  function unlock(event) {
    if (event.isTrusted && !button.contains(event.target) && context?.state!=="running") play(true);
  }
  document.addEventListener("click",unlock,true);
  document.addEventListener("keydown",unlock,true);
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) { player?.pause(); context?.suspend(); }
    else play();
  });
  play();
  const position=()=>enabled && barLength && context.state==="running" ? (context.currentTime-origin)/barLength : null;
  position.select=select;
  position.voice=audio=>{
    if(!enabled || !context || context.state!=="running") return;
    context.createMediaElementSource(audio).connect(output);
    return audio.play();
  };
  position.level=()=>{
    if (!analyser || !enabled || context.state!=="running") return;
    analyser.getByteFrequencyData(spectrum);
    let value=0;
    for (let i=1;i<=15;i++) value+=spectrum[i]/3825;
    energy+=(value-energy)*.042;
    accent=Math.max(.84*accent,Math.min(1,(value-energy)*7+.15*value));
    return accent;
  };
  position.record=()=>{
    if (!enabled || !output || !context.createMediaStreamDestination) return;
    const node=context.createMediaStreamDestination();
    output.connect(node);
    return {track:node.stream.getAudioTracks()[0],close:()=>output.disconnect(node)};
  };
  return position;
}
