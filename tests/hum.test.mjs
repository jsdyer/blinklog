import {test} from "node:test";
import assert from "node:assert/strict";
import {samples} from "../web/hunt/config.mjs";
import {clock, example, measure, detect, cadence, encodeLog, parseLog, eventCSV, rate} from "../web/hunt/signal.mjs";

test("Synthetic ceiling hum passes the same spectral detector as an imported recording",()=>{
  const frames=measure(example(samples[0]),30,240);
  const {events}=detect(frames,10,.2);
  assert.deepEqual(events.map(e=>e.start),[6,60,114,168,222]);
  assert.ok(events.every(e=>e.hz===120&&e.length===1));
  const result=cadence(events,240);
  assert.equal(result.period,54);
  assert.equal(result.state,"steady");
  assert.equal(clock(result.next),"04:36");
  assert.equal(cadence(events,300).state,"stopped");
  assert.equal(cadence(events.slice(0,2),85).state,"few");
  assert.equal(cadence(events.filter((_,i)=>i!==2),240).state,"uneven");
  assert.equal(detect(frames,10,2).events.length,0);
  assert.match(eventCSV(events,new Set([60])),/114,1,120,[^,]+,true,108.0/);
});
test("The high chirp stays out of the low band and a new preset works",()=>{
  const pcm=example({pitch:2650,length:.4,starts:[1.2,3.7,6.2],seconds:7});
  assert.equal(detect(measure(pcm,30,240),12,.2).events.length,0);
  const {events}=detect(measure(pcm,1000,4000),12,.2);
  assert.equal(events.length,3);
  assert.equal(cadence(events,7).period,2.5);
  assert.equal(cadence(events,7).state,"early");
  assert.equal(cadence(detect(measure(example(samples[2]),30,240),10,.2).events,43).state,"uneven");
});
test("Steady tones and silence do not generate periodic cycles",()=>{
  for(const amp of [0,.4]){
    const pcm=Float32Array.from({length:rate*3},(_,i)=>amp*Math.sin(2*Math.PI*120*i/rate));
    const frames=measure(pcm,30,240);
    assert.equal(detect(frames,5,.1).events.length,0);
    if(amp)assert.ok(Math.abs(frames[0].level-10*Math.log10(amp*amp/2))<.01);
  }
});
test("A missing frame can be bridged, a corrupted log cannot",()=>{
  const levels=[-60,-60,-15,-60,-20,-60,-60,-20,-60,-60];
  const frames=levels.map(level=>({level,hz:100}));
  const log=encodeLog(frames,30,240);
  assert.deepEqual(parseLog(log,12),{lo:30,hi:240,frames});
  assert.deepEqual(detect(frames,10,.2).events,[{level:-15,hz:100,start:.2,length:.3}]);
  for(const bad of [log.replace("0.1,","0.5,"),log.replace("240","300"),log.replace("-60","=1"),"wrong header"]){
    assert.throws(()=>parseLog(bad,12));
  }
});
