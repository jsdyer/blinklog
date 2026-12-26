import {samples, options} from "./config.mjs";
import {rate, clock, example, measure, detect, cadence, eventCSV, encodeLog, parseLog} from "./signal.mjs";

const $=id=>document.getElementById(id);
const text=(id,s)=>$(id).textContent=s;
const sec=n=>Number(n.toFixed(2))+" s";
const size=12;
let pcm, frames, low, high, signal, result, selected=0, firstRow=0, keep, context, playing;
const excluded=new Set();
const choices=options.bands;
const sampleButtons=samples.map((sample,i)=>{
  const b=document.createElement("button");
  b.textContent=sample.title;
  b.onclick=()=>demo(i);
  $("examples").appendChild(b);
  return b;
});
function resetBand(){
  $("band").replaceChildren();
  for (const [title,lo,hi] of choices) $("band").add(new Option(title+" · "+lo+"–"+hi+" Hz"));
  $("band").disabled=false;
}
function defaults(){
  $("rise").value=options.defaultRise;
  $("minimum").value=options.minDuration;
}
function stop(){
  if(playing){playing.onended=null;playing.stop();playing.disconnect();playing=null}
  text("play","Listen");
}
function switchSource(label, index){
  stop();
  text("source",label);
  sampleButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
  defaults();
  resetBand();
}
function demo(i){
  const sample=samples[i];
  switchSource(sample.title+" · simulated",i);
  pcm=example(sample);
  $("band").selectedIndex=choices.findIndex(([,lo,hi])=>sample.pitch>=lo&&sample.pitch<=hi);
  text("status","Try a sample, or open up to "+options.maxSeconds/60+" minutes of audio ("+options.maxMiB+" MB) or a level CSV. Files stay on this device.");
  remeasure();
}

function remeasure(){
  if (pcm) {
    [,low,high]=choices[$("band").selectedIndex];
    frames=measure(pcm,low,high);
  }
  analyze();
}
function analyze(){
  stop();
  selected=firstRow=0; excluded.clear();
  text("gain",$("rise").value+" dB");
  signal=detect(frames,+$("rise").value,+$("minimum").value);
  const {floor,threshold}=signal;
  text("help","Background "+floor.toFixed(1)+" dBFS · Detection line "+threshold.toFixed(1)+" dBFS · "+
    clock(frames.length/10)+" measured. Changing a filter restores all bursts.");
  update();
}
function update(){
  const used=signal.events.filter(e=>!excluded.has(e.start));
  result=cadence(used, frames.length/10);
  const {state,period,next,gaps,typical}=result;
  const n=used.length;
  text("count",n+" burst"+(n===1?"":"s"));
  text("period",period?"Every "+sec(period):state==="few"?(n?"Keep listening":"No bursts"):state==="stopped"?"Pattern stopped":"Uneven gaps");
  text("quality",({
    steady:"Steady timing across all "+gaps.length+" gaps. Typical burst "+sec(typical)+".",
    early:"Early lead from "+gaps.length+" gaps. Try a longer clip to check.",
    uneven:"The gaps vary too much to predict another burst.",
    stopped:"The recording continued past a predicted start without another burst.",
    few:n?"Include at least three bursts to estimate a rhythm.":"Try another band or lower the rise. Continuous sound may have no bursts."
  })[state]);
  text("next",period?clock(next):"—");
  $("pin").disabled=!period;
  $("csv").disabled=!signal.events.length;
  const total=signal.events.length;
  text("detail",total?("Select a start time to inspect it. Untick any stray sounds. "+n+" of "+total+" included. Gaps run from one included start to the next."):"No bursts to list at these settings.");
  let last=null;
  signal.events.forEach(e=>{
    e.gap=null;
    if(!excluded.has(e.start)){
      if(last!==null)e.gap=e.start-last;
      last=e.start;
    }
  });
  comparison();
  focusBurst(selected);
}
function comparison(){
  $("unpin").hidden=!keep;
  if(!keep) return text("compared","Only the timing, burst count and band stay in this tab.");
  let s="Kept "+sec(keep.period)+" between starts · "+keep.count+" bursts · "+keep.band+" Hz. ";
  if(result.period) s+="The current gap differs by "+sec(Math.abs(result.period-keep.period))+". A similar rhythm can have a different source.";
  text("compared",s);
}
function table(){
  const rows=$("bursts");
  const {events}=signal;
  rows.replaceChildren();
  events.slice(firstRow,firstRow+size).forEach((e,j)=>{
    const idx=j+firstRow, row=rows.insertRow();
    row.classList.toggle("active",idx===selected);
    row.classList.toggle("excluded",excluded.has(e.start));
    const check=document.createElement("input");
    check.type="checkbox"; check.checked=!excluded.has(e.start);
    check.setAttribute("aria-label","Include burst at "+clock(e.start));
    check.onchange=()=>{
      if(check.checked) excluded.delete(e.start);
      else excluded.add(e.start);
      selected=idx;update();
      rows.rows[j].querySelector("input").focus({preventScroll:true});
    };
    row.insertCell().appendChild(check);
    const b=document.createElement("button");
    b.textContent=clock(e.start);
    b.setAttribute("aria-pressed",String(idx===selected));
    b.onclick=()=>{focusBurst(idx);$("chart").focus()};
    row.insertCell().appendChild(b);
    for(const value of [sec(e.length),e.hz+" Hz",e.gap===null?"—":sec(e.gap)]) row.insertCell().textContent=value;
  });
  $("pages").hidden=events.length<=size;
  $("back").disabled=!firstRow;
  $("forward").disabled=firstRow+size>=events.length;
  text("range",(firstRow+1)+"–"+Math.min(events.length,firstRow+size)+" of "+events.length);
}

function focusBurst(i){
  stop();
  const events=signal.events;
  selected=Math.min(Math.max(0,i),Math.max(0,events.length-1));
  firstRow=Math.floor(selected/size)*size;
  const e=events[selected];
  $("prev").disabled=!selected;
  $("nextEvent").disabled=selected>=events.length-1;
  $("play").disabled=!pcm||!e;
  text("selection",e?[clock(e.start),sec(e.length),e.hz+" Hz",e.level.toFixed(1)+" dBFS"].join(" · "):"No burst selected");
  if(!pcm)text("play","Log only");
  table();draw();
}

function draw(){
  if(!frames)return;
  const c=$("chart"), w=c.clientWidth, h=c.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  c.width=w*scale;c.height=h*scale;
  const ctx=c.getContext("2d");ctx.scale(scale,scale);
  ctx.font="12px monospace";ctx.fillStyle="#dbd8f2";
  const x=t=>40+t/(frames.length/10)*(w-65);
  let min=-30;
  for(const f of frames)min=Math.min(min,f.level);
  min=Math.floor(min/10)*10;
  const max=Math.max(0,Math.ceil(signal.threshold/10)*10);
  const y=v=>12+(h-42)*(max-v)/(max-min);
  const line=(a,b,d,e,color,width=1)=>{
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(d,e);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  };
  const n=w<500?2:4;
  for(let i=0;i<=n;i++){
    const t=frames.length/10*i/n, a=x(t);
    ctx.textAlign="center";
    ctx.fillText(clock(t),Math.min(w-32,a),h-5);
    line(a,12,a,h-30,"#473f66");
  }
  for(let i=0;i<4;i++){
    const level=Math.round(min+(max-min)*i/3);
    ctx.textAlign="right";ctx.fillText(String(level),32,y(level)+4);
    line(40,y(level),w-25,y(level),"#473f66");
  }
  ctx.beginPath();
  // Bucket long traces by screen column, preserving peaks and valleys.
  const bucket=Math.max(1,Math.floor(frames.length/(w*2)));
  for(let i=0;i<frames.length;i+=bucket){
    let floor=Infinity,ceil=-Infinity;
    for(let j=i;j<Math.min(frames.length,i+bucket);j++){
      floor=Math.min(floor,frames[j].level);ceil=Math.max(ceil,frames[j].level);
    }
    ctx.lineTo(x(i/10),y(floor));if(ceil!==floor)ctx.lineTo(x(i/10),y(ceil));
  }
  ctx.strokeStyle="#74e7d5";ctx.lineWidth=1.5;ctx.stroke();
  ctx.setLineDash([5,4]);
  line(40,y(signal.threshold),w-25,y(signal.threshold),"#ebe4ff");ctx.setLineDash([]);
  signal.events.forEach((e,i)=>{
    if(i===selected||excluded.has(e.start)){
      const a=x(e.start),color=i===selected?"#ffca78":"#aca2c4";
      line(a,y(min),a,y(e.level),color,3);
      ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(a,y(e.level),5,0,Math.PI*2);ctx.fill();
    }
  });
}
const chart=$("chart");
chart.onclick=e=>{
  const t=(e.offsetX-40)/(chart.clientWidth-65)*frames.length/10;
  let nearest=0;
  signal.events.forEach((item,i)=>{
    if(Math.abs(item.start-t)<Math.abs(signal.events[nearest].start-t))nearest=i;
  });
  focusBurst(nearest);
};
chart.onkeydown=e=>{
  if(["ArrowRight","ArrowLeft"].includes(e.key)){
    e.preventDefault();focusBurst(selected+(e.key==="ArrowRight"?1:-1));
  }
};
new ResizeObserver(draw).observe(chart);
$("prev").onclick=()=>focusBurst(selected-1);
$("nextEvent").onclick=()=>focusBurst(selected+1);
$("back").onclick=()=>focusBurst(firstRow-size);
$("forward").onclick=()=>focusBurst(firstRow+size);
$("rise").oninput=analyze;
$("minimum").onchange=analyze;
$("band").onchange=remeasure;
$("reset").onclick=()=>{defaults();analyze()};
$("pin").onclick=()=>{
  keep={period:result.period, count:result.gaps.length+1, band:low+"–"+high};
  comparison();
};
$("unpin").onclick=()=>{keep=null;comparison()};
$("play").onclick=async()=>{
  if(playing){stop();return}
  try{
    context??=new AudioContext();
    await context.resume();
    const e=signal.events[selected];
    if(!e||!pcm||playing)return;
    const start=Math.max(0,Math.round((e.start-.45)*rate));
    const data=pcm.subarray(start,Math.round((e.start+Math.min(4,e.length)+.45)*rate));
    const b=context.createBuffer(1,data.length,rate);b.copyToChannel(data,0);
    playing=context.createBufferSource();playing.buffer=b;
    playing.connect(context.destination);
    playing.onended=()=>{playing?.disconnect();playing=null;text("play","Listen")};
    playing.start();text("play","Stop");
  }catch{stop();text("status","Playback unavailable. You can still inspect the timing.")}
};
function save(filename, data){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([data],{type:"text/csv"}));
  a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$("csv").onclick=()=>save("hum-events.csv",eventCSV(signal.events,excluded));
$("levels").onclick=()=>save("hum-levels.csv",encodeLog(frames,low,high));
$("open").onclick=()=>$("file").click();
async function readAudio(file){
  const object=URL.createObjectURL(file);
  try{
    const audio=new Audio();
    audio.preload="metadata";
    const duration=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Could not check the length. Try a WAV or MP3.")),12000);
      audio.onloadedmetadata=()=>{clearTimeout(timer);resolve(audio.duration)};
      audio.onerror=()=>{clearTimeout(timer);reject(Error("This file could not be opened. Try a WAV or MP3."))};
      audio.src=object;
    });
    if(!Number.isFinite(duration)||duration>options.maxSeconds)
      throw Error("Use a clip with a known length of up to "+options.maxSeconds/60+" minutes. Trim long recordings or use a level log.");
    const ctx=new OfflineAudioContext(1,rate,rate);
    const output=await ctx.decodeAudioData(await file.arrayBuffer());
    if(output.duration<.1||output.duration>options.maxSeconds)throw Error("Use at least 0.1 s and at most "+options.maxSeconds+" s of sound.");
    return output.getChannelData(0);
  }finally{URL.revokeObjectURL(object)}
}
$("file").onchange=async()=>{
  const file=$("file").files[0];$("file").value="";
  if(!file)return;
  stop();text("status","Reading your file locally…");
  $("open").disabled=true;
  for(const b of sampleButtons)b.disabled=true;
  try{
    if(file.size>options.maxMiB*1024**2)throw Error("File too large. Choose at most "+options.maxMiB+" MB.");
    if(/\.csv$/i.test(file.name)){
      const log=parseLog(await file.text(),options.maxLogHours);
      switchSource("Local level log",-1);
      pcm=null;frames=log.frames;low=log.lo;high=log.hi;
      $("band").replaceChildren(new Option("Logged · "+low+"–"+high+" Hz"));
      $("band").disabled=true;analyze();
      text("status","Level log open. It contains one band and no playable sound. Select an example to clear it.");
    }else{
      const input=await readAudio(file);
      switchSource("Local recording",-1);
      pcm=input;remeasure();
      text("status","First channel open on this device. Select an example to clear your clip.");
    }
  }catch(error){
    text("status",(error.name==="Error"?error.message:"Could not decode this file. Try WAV or MP3.")+" Previous result retained.");
  }finally{
    $("open").disabled=false;
    for(const b of sampleButtons)b.disabled=false;
  }
};
demo(0);
