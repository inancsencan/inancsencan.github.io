/* NeuralField Audio v3.3.1 – generative ambient soundscape, no audio assets. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const button=$('audio-toggle'),volume=$('audio-volume'),volumeLabel=$('audio-volume-text'),status=$('audio-status');
  if(!button||!volume)return;
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  let ctx,master,compressor,voices=[],airSource,airFilter,airGain,shimmerSource,shimmerFilter,shimmerGain;
  let enabled=false,features=[0,0,0,0],delta=0,lastToken=0,pulse=0,phase=0,prev=0,anim=0;
  let noiseSeed=1337,lastChime=0;
  const rnd=()=>{noiseSeed=(Math.imul(noiseSeed,1664525)+1013904223)>>>0;return noiseSeed/4294967296;};
  const audioOverride=$('audio-test-override'),audioTest=$('audio-test-corruption'),audioTestValue=$('audio-test-value');
  const corruption=()=>{
    if(audioOverride?.checked)return clamp(Number(audioTest?.value||0)/100,0,1);
    return clamp(Number($('corruption')?.value||0)/100,0,1);
  };
  function updateTestDisplay(){
    if(audioTest)audioTest.disabled=!audioOverride?.checked;
    if(audioTestValue)audioTestValue.textContent=(audioTest?.value||0)+'%';
  }
  audioOverride?.addEventListener('change',updateTestDisplay);
  audioTest?.addEventListener('input',updateTestDisplay);
  updateTestDisplay();
  function startVoice(type,gain,pan){
    const osc=ctx.createOscillator(),amp=ctx.createGain(),stereo=ctx.createStereoPanner();
    osc.type=type;amp.gain.value=gain;stereo.pan.value=pan;
    osc.connect(amp);amp.connect(stereo);stereo.connect(master);osc.start();
    const voice={osc,amp,stereo,baseGain:gain};voices.push(voice);return voice;
  }
  function loopNoise(){
    const samples=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const buf=samples.getChannelData(0);
    let brown=0;
    for(let i=0;i<buf.length;i++){
      brown=(brown+(rnd()*2-1)*0.032)*0.996;
      buf[i]=clamp(brown*3,-1,1);
    }
    const src=ctx.createBufferSource();src.buffer=samples;src.loop=true;src.start();return src;
  }
  function create(){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    master=ctx.createGain();master.gain.value=0;
    compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-23;
    compressor.knee.value=18;compressor.ratio.value=8;compressor.attack.value=.012;compressor.release.value=.35;
    master.connect(compressor);compressor.connect(ctx.destination);
    // Slow beating chords rather than a fixed sine tone.
    startVoice('triangle',.17,-.35);
    startVoice('sine',.15,.30);
    startVoice('sine',.10,-.08);
    startVoice('triangle',.075,.55);
    startVoice('sine',.065,-.65);
    // Broad moving wind texture, with a brighter secondary layer.
    airSource=loopNoise();airFilter=ctx.createBiquadFilter();airFilter.type='lowpass';airFilter.frequency.value=540;
    airGain=ctx.createGain();airGain.gain.value=.085;airSource.connect(airFilter);airFilter.connect(airGain);airGain.connect(master);
    shimmerSource=loopNoise();shimmerFilter=ctx.createBiquadFilter();shimmerFilter.type='bandpass';
    shimmerFilter.frequency.value=900;shimmerFilter.Q.value=.8;shimmerGain=ctx.createGain();shimmerGain.gain.value=.011;
    shimmerSource.connect(shimmerFilter);shimmerFilter.connect(shimmerGain);shimmerGain.connect(master);
  }
  function chime(){
    if(!enabled||!ctx||ctx.state!=='running')return;
    const now=ctx.currentTime;
    if(now-lastChime<.5)return;lastChime=now;
    const c=corruption(),f=features;
    const fundamental=150+Math.abs(f[0])*70+c*100;
    for(let i=0;i<2;i++){
      const osc=ctx.createOscillator(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
      osc.type=i?'triangle':'sine';osc.frequency.value=fundamental*(i?1.51+c*.16:1);
      pan.pan.value=i?.55:-.45;
      const level=i?.018:.035;gain.gain.setValueAtTime(0,now+i*.09);
      gain.gain.linearRampToValueAtTime(level,now+i*.09+.045);
      gain.gain.exponentialRampToValueAtTime(.0001,now+i*.09+1.7);
      osc.connect(gain);gain.connect(pan);pan.connect(master);
      osc.start(now+i*.09);osc.stop(now+i*.09+1.75);
    }
  }
  function update(ts){
    anim=requestAnimationFrame(update);
    if(!ctx||ctx.state!=='running')return;
    if(ts-prev<40)return;
    const dt=prev?Math.min((ts-prev)/1000,.1):.04;prev=ts;phase+=dt;
    const now=ctx.currentTime,c=corruption(),f=features;
    const activity=Math.exp(-Math.max(0,ts-lastToken)/5500),d=clamp(delta,0,1.2);
    const longSwell=Math.sin(phase*.37),slowSwell=Math.sin(phase*.13+1.4);
    const root=63+f[0]*14+Math.sin(phase*.14)*3+c*7;
    const intervals=[1,1.505+f[1]*.03+c*.065,2.01+f[2]*.045,2.505+f[3]*.045+c*.12,3.015+f[0]*.035];
    for(let i=0;i<voices.length;i++){
      const v=voices[i];const vibrato=Math.sin(phase*(.43+i*.12)+i*1.7)*(.3+c*1.5);
      v.osc.frequency.setTargetAtTime(clamp(root*intervals[i]+vibrato,35,600),now,.2);
      const motion=.65+.3*Math.sin(phase*(.37+i*.09)+i*1.9);
      v.amp.gain.setTargetAtTime(v.baseGain*(motion+c*.15+activity*.07),now,.25);
      v.stereo.pan.setTargetAtTime(clamp(Math.sin(phase*.11+i*1.7)*.65,-.85,.85),now,.35);
    }
    airFilter.frequency.setTargetAtTime(460+230*longSwell+420*activity+550*c,now,.24);
    airGain.gain.setTargetAtTime(.082+.027*slowSwell+.05*c+.025*activity,now,.3);
    shimmerFilter.frequency.setTargetAtTime(570+Math.abs(f[1])*900+c*1000+280*Math.sin(phase*.21),now,.3);
    shimmerGain.gain.setTargetAtTime(.009+.019*c+.02*d*activity,now,.3);
    const v=clamp(Number(volume.value)/100,0,1);
    // Much stronger range than v3.3, while compressor limits transient peaks.
    master.gain.setTargetAtTime(enabled?v*.72:0,now,.13);
    pulse=Math.max(0,pulse-dt*.35);
    status.textContent=enabled?'ON · '+Math.round(c*100)+'% CORRUPTION':'OFF · CLICK TO START';
  }
  async function toggle(){
    try{
      if(!ctx)create();if(ctx.state==='suspended')await ctx.resume();
      enabled=!enabled;button.textContent=enabled?'♪ MUTE SOUND':'♪ ENABLE SOUND';
      button.setAttribute('aria-pressed',String(enabled));
      if(!anim)anim=requestAnimationFrame(update);
      if(!enabled)master.gain.setTargetAtTime(0,ctx.currentTime,.07);
    }catch(e){status.textContent='AUDIO ERROR · '+(e.message||e.name);console.error('NeuralField audio',e);}
  }
  button.addEventListener('click',toggle);
  volume.addEventListener('input',()=>volumeLabel.textContent=volume.value+'%');
  window.neuralFieldAudioToken=ev=>{
    const arr=ev.activation;if(!Array.isArray(arr)||arr.length<4)return;
    const sums=[0,0,0,0],counts=[0,0,0,0];
    for(let i=0;i<arr.length;i++){
      const n=Number(arr[i]);if(!Number.isFinite(n))continue;const k=i%4;
      sums[k]+=Math.tanh(n*.16);counts[k]++;
    }
    for(let i=0;i<4;i++)features[i]=features[i]*.7+(counts[i]?sums[i]/counts[i]:0)*.3;
    delta=delta*.7+clamp(Number(ev.mean_change)||0,0,2)*.3;
    lastToken=performance.now();
  };
  window.neuralFieldAudioReply=()=>{pulse=1;chime();};
  window.neuralFieldAudioReset=()=>{features=[0,0,0,0];delta=0;pulse=0;};
})();
