// One real 1024-sample Hann window per 100 ms. FFT bins are 10 Hz apart.
export const rate = 10240;
const size = rate / 10;
const vector = fn => Float64Array.from({length:size}, (_, i) => fn(i));
const windowFn = vector(i => .5 - .5 * Math.cos(2 * Math.PI * i / size));
const sine = vector(i => Math.sin(-2 * Math.PI * i / size));
const cosine = vector(i => Math.cos(-2 * Math.PI * i / size));
const order = vector(i => parseInt(i.toString(2).padStart(10, '0').split('').reverse().join(''), 2));
const powerScale = 2 / (size * size * 0.375);
export const db = power => 10 * Math.log10(Math.max(power, 1e-12));

export function example({starts, length, pitch, seconds}) {
  const pcm = new Float32Array(Math.round(rate * seconds));
  let seed = 123;
  for (let i=0; i<pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pcm[i] = (seed / 4294967296 - .5) * .018;
  }
  for (const start of starts) {
    const count = Math.round(rate * length);
    for (let i=0; i<count; i++) {
      const fade = Math.min(1, i/250, (count-1-i)/250);
      pcm[Math.round(start * rate) + i] += .145 * fade * Math.sin(2 * Math.PI * pitch * i / rate);
    }
  }
  return pcm;
}

export function measure(pcm, lo, hi) {
  const re = new Float64Array(size), im = new Float64Array(size), frames = [];
  if (lo < 10 || hi > 4000 || lo > hi) throw Error("Choose a band between 10 and 4000 Hz.");
  for (let offset=0; offset + size <= pcm.length; offset+=size) {
    im.fill(0);
    for (let j=0; j<size; j++) re[order[j]]=pcm[offset+j]*windowFn[j];
    for (let half=1; half<size; half*=2) {
      const step=size/(2*half);
      for (let a=0; a<size; a+=2*half) {
        for (let k=0; k<half; k++) {
          const x=a+k, y=x+half, t=k*step;
          const u=re[y]*cosine[t]-im[y]*sine[t], v=re[y]*sine[t]+im[y]*cosine[t];
          re[y]=re[x]-u; im[y]=im[x]-v;
          re[x]+=u; im[x]+=v;
        }
      }
    }
    let power=0, peak=0, hz=0;
    for (let i=Math.ceil(lo/10); i<=Math.floor(hi/10); i++) {
      const mag=re[i]*re[i]+im[i]*im[i];
      power+=mag;
      if (mag>peak) {peak=mag; hz=i*10}
    }
    frames.push({level:db(power*powerScale), hz});
  }
  return frames;
}

export function detect(frames, rise, minDuration) {
  const ordered=frames.map(f=>f.level).sort((a,b)=>a-b);
  const floor=ordered[Math.floor(ordered.length*.3)];
  const threshold=Math.max(-90, floor+rise);
  const events=[];
  let first=-1, last=-1, peak=-1;
  for (let i=0; i<=frames.length; i++) {
    if (i<frames.length && frames[i].level>=threshold) {
      if (first<0) first=peak=i;
      if (frames[i].level>frames[peak].level) peak=i;
      last=i;
    } else if (first>=0 && (i===frames.length || i-last>1)) {
      if (last-first+1 >= Math.round(minDuration*10)) {
        events.push({start:first/10, length:(last-first+1)/10, ...frames[peak]});
      }
      first=-1;
    }
  }
  return {events, threshold, floor};
}

function median(values) {
  const sorted=values.slice().sort((a,b)=>a-b);
  return (sorted[Math.floor(sorted.length/2)] + sorted[Math.floor((sorted.length-1)/2)])/2;
}

export function cadence(events, duration) {
  const gaps=events.slice(1).map((e,i)=>e.start-events[i].start);
  const result={gaps, typical:events.length ? median(events.map(e=>e.length)) : null};
  if (gaps.length<2) return {...result, state:"few"};
  const period=median(gaps), tolerance=Math.max(0.2, period*.08);
  const agrees=gaps.every(g=>Math.abs(g-period)<=tolerance+1e-8);
  const next=events.at(-1).start+period;
  if (!agrees) return {...result, state:"uneven"};
  if (next+tolerance<duration) return {...result, state:"stopped"};
  return {...result, state:gaps.length>=4?"steady":"early", period, next};
}

export function clock(t) {
  const ds=Math.round(t*10), min=Math.floor(ds/600), sec=Math.floor(ds/10)%60;
  return String(min).padStart(2,"0")+":"+String(sec).padStart(2,"0")+(ds%10?"."+(ds%10):"");
}

export function eventCSV(events, excluded) {
  let previous=null;
  const rows=["start_s,duration_s,peak_hz,peak_band_dbfs,included,gap_from_previous_included_s"];
  for (const e of events) {
    const keep=!excluded.has(e.start);
    rows.push([e.start,e.length,e.hz,e.level.toFixed(2),keep,
      keep && previous!==null?(e.start-previous).toFixed(1):""].join(","));
    if(keep) previous=e.start;
  }
  return rows.join("\r\n")+"\r\n";
}

export const header="time_s,level_dbfs,peak_hz,low_hz,high_hz";

export function encodeLog(frames, lo, hi) {
  return [header,...frames.map((f,i)=>[i/10,f.level.toFixed(4),f.hz,lo,hi].join(","))].join("\r\n")+"\r\n";
}

export function parseLog(text, maxHours) {
  const lines=text.trim().split(/\r?\n/);
  if (lines.shift()!==header || !lines.length) throw Error("Choose a Hum Hunt level log. Event lists and other CSV formats cannot be reopened.");
  if (lines.length>maxHours*36000) throw Error("Keep level logs to "+maxHours+" hours or less.");
  let lo,hi;
  const frames=lines.map((line,i)=>{
    const parts=line.split(",");
    const [time,level,hz,a,b]=parts.map(Number);
    if(i===0){lo=a;hi=b}
    if (parts.length!==5 || parts.some(x=>!x.trim()) || ![time,level,hz,a,b].every(Number.isFinite)
      || time!==i/10 || level < -120 || level>6 || lo!==a || hi!==b || lo<10 || hi>4000 || lo>hi
      || (hz!==0 && (hz<lo || hz>hi)) || hz%10 || lo%10 || hi%10) {
      throw Error("Check the values on line "+(i+2)+". Use one frequency band and consecutive 0.1 s readings starting at zero.");
    }
    return {level,hz};
  });
  return {lo,hi,frames};
}
