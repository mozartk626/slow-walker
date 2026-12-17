const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(extra={}) {
  const src=fs.readFileSync(__dirname+'/../gps.js','utf8');
  return vm.runInNewContext(src+`
    saveDraft = () => {};
    Object.assign(GPS,{active:true,breakSegment:true,lastFixAt:0});
    ({GPS,gpsOnPoint,trackAnalysis,walkIntervals,loadTrackPoints,refreshGpsFix,paceRGB})
  `,{document:{addEventListener(){}},window:{addEventListener(){}},gpsOnUpdate(){},...extra});
}
function fix(m,sec,speed=1,accuracy=4) {
  return {coords:{latitude:1.32+m/111195,longitude:103.8,accuracy,speed},timestamp:1700000000000+sec*1000};
}
test('accurate short steps, repeated positions and an out-and-back retain measured turns',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  [0,1.5,3,4.5,6,7.5,6,4.5,3,1.5,0].forEach((x,i)=>gpsOnPoint(fix(x,i)));
  assert.equal(GPS.points.length,11);
  assert(Math.abs(GPS.distanceM-15)<0.1);
  const a=trackAnalysis(GPS.points);
  assert.equal(a.turns.length,1);
  assert.equal(a.turns[0],5);
});
test('jitter and jumps do not rewrite timestamps or add distance across GPS gaps',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  [fix(0,0),fix(.5,1),fix(2,2,0),fix(100,3),fix(40,4,1,100),fix(50,30),fix(52,32)].forEach(gpsOnPoint);
  assert.equal(GPS.points[0].at,new Date(1700000000000).toISOString());
  assert.equal(GPS.points.length,3);
  assert(Math.abs(GPS.distanceM-2)<0.1);
  assert.equal(trackAnalysis(GPS.points).runs[0].from,1);
});
test('speed colours, unknown times, pauses and historical estimates',()=>{
  const {trackAnalysis}=setup();
  const points=[0,1,2,3,4,5,6].map(i=>({lat:1.3+i/111195,lng:103.8,at:new Date(1000*i).toISOString()}));
  points[1].speed=0; points[2].speed=1; points[3].speed=2;
  points[4].segmentStart=true; points[6].at=null;
  const result=trackAnalysis(points);
  assert.deepEqual(Array.from(result.runs,r=>r.band),[0,1,2,1,3]);
  assert.equal(result.speeds[4],null);
  assert(Math.abs(result.speeds[5]-3.6)<.1);
});
test('long cloud tracks retain their end and segment boundaries',async()=>{
  const rows=Array.from({length:1201},(_,i)=>({seq:i+(i>=500?1:0),speed_mps:0.4,accuracy_m:4}));
  const sb={from(){return this},select(){return this},eq(){return this},order(){return this},
    gt(_,v){this.cursor=v;return this},limit(n){return {data:rows.filter(p=>p.seq>this.cursor).slice(0,n)}}};
  const points=await setup({account:{sb}}).loadTrackPoints(1);
  assert.equal(points.length,1201);
  assert(points[500].segmentStart);
  assert.equal(points[1200].speed,0.4);
});

test('Google map layers keep earlier legs and follow the replay cursor',()=>{
  const src=fs.readFileSync(__dirname+'/../gps-ui.js','utf8');
  class Layer {
    constructor(opts){this.opts=opts}
    setVisible(v){this.visible=v}
    setPath(path){this.path=path}
  }
  const paint=vm.runInNewContext(src.slice(src.indexOf('function paintGoogleTrack'),src.indexOf('function turnBadge'))+'\npaintGoogleTrack',
    {uiText:label=>label,google:{maps:{Polyline:Layer,Marker:Layer,SymbolPath:{CIRCLE:0}}},WALK_BANDS:[{color:'blue'},{color:'green'}]});
  const layers={lines:[],turns:[]},pts=[1,2,3,4,5].map(lat=>({lat,lng:103.8}));
  const analysis={runs:[{from:0,end:2,band:0},{from:3,end:4,band:1}],turns:[2]};
  paint({},layers,pts,analysis,4);
  assert.deepEqual(layers.lines.map(l=>l.path.length),[3,2]);
  paint({},layers,pts,analysis,1);
  assert.equal(layers.lines[0].path.length,2);
  assert(!layers.lines[1].visible && !layers.turns[0].visible);
  paint({},layers,pts,analysis,4);
  assert(layers.lines[1].visible && layers.turns[0].visible);
});

test('sparse historical data keeps the original observations without implausible walking speeds',()=>{
  const {trackAnalysis}=setup();
  const points=[0,1,2,3,1120,1121].map((sec,i)=>({
    lat:1.3+6.14*i/111195,lng:103.8,at:new Date(sec*1000).toISOString()
  }));
  const original=JSON.stringify(points);
  const result=trackAnalysis(points);
  assert.equal(result.runs.length,0);
  assert.equal(result.suspect.length,4);
  assert.equal(result.turns.length,0);
  assert(result.speeds.every(s=>s===null));
  assert.equal(JSON.stringify(points),original);
});
test('visible stale walks retry once, ignore stale callbacks and never restart pauses',()=>{
  const requests=[];
  const document={hidden:false,addEventListener(){}};
  const {GPS,refreshGpsFix}=setup({document,navigator:{geolocation:{
    getCurrentPosition(ok,err,opts){requests.push({ok,opts})}
  }}});
  GPS.resumedAt=Date.now();
  refreshGpsFix();
  assert.equal(requests.length,0);
  GPS.resumedAt-=15000;
  document.hidden=true;
  refreshGpsFix();
  assert.equal(requests.length,0);
  document.hidden=false;
  refreshGpsFix(true);
  refreshGpsFix();
  assert.equal(requests.length,1);
  assert.equal(requests[0].opts.maximumAge,0);
  GPS.generation++;
  requests[0].ok(fix(0,1));
  assert.equal(GPS.points.length,0);
  GPS.paused=true;
  GPS.retriedAt=0;
  refreshGpsFix(true);
  assert.equal(requests.length,1);
});

function nativeFix(m,sec,speed=1,uncertainty=.2) {
  const pos=fix(m,sec,speed);
  pos.coords.speedAccuracy=uncertainty;
  return pos;
}
test('precise stationary velocity rejects GPS wander without moving the restart anchor',()=>{
  const {GPS,gpsOnPoint}=setup();
  gpsOnPoint(nativeFix(0,0));
  for(let i=1;i<=40;i++) gpsOnPoint(nativeFix(i%2?6:-5,i,0));
  assert.equal(GPS.distanceM,0);
  gpsOnPoint(nativeFix(1,41));
  assert(Math.abs(GPS.distanceM-1)<.01);
  assert(!GPS.points[1].segmentStart);
  assert.equal(GPS.points.length,4);
});
test('one metre native steps preserve a short out and back and reject a side jump',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  [0,1,2,3,4,5,6,7,6,5,4,3,2,1,0].forEach((x,i)=>gpsOnPoint(nativeFix(x,i)));
  gpsOnPoint(nativeFix(7,15));
  assert(Math.abs(GPS.distanceM-14)<.01);
  assert.equal(trackAnalysis(GPS.points).turns[0],7);
});
test('uncertain native speed uses distance estimate and gradient interpolates',()=>{
  const {GPS,gpsOnPoint,trackAnalysis,paceRGB}=setup();
  gpsOnPoint(nativeFix(0,0));
  gpsOnPoint(nativeFix(3,3,8,4));
  assert.equal(GPS.points[1].speed,null);
  assert(Math.abs(trackAnalysis(GPS.points).speeds[1]-3.6)<.01);
  assert.notDeepEqual(paceRGB(3),paceRGB(4));
  assert.deepEqual(paceRGB(9),paceRGB(8));
  assert.notDeepEqual(paceRGB(null),paceRGB(0));
});

test('short weak-signal spikes are softened without smearing across pause or changing geometry',()=>{
  const {trackAnalysis}=setup();
  const pts=Array.from({length:30},(_,i)=>({lat:1.3+i*3/111195,lng:103.8,
    at:new Date(i*3000).toISOString(),accuracy:15,speed:i===8?4:i<15?1:2,segmentStart:i===15}));
  const copy=JSON.stringify(pts);
  const a=trackAnalysis(pts);
  assert(a.speeds[8]<4);
  assert.equal(a.speeds[15],null);
  assert(Math.abs(a.speeds[16]-7.2)<.01);
  assert.equal(a.breaks.length,1);
  assert.equal(JSON.stringify(pts),copy);
});
test('manual pauses, inferred old pause and actual GPS losses remain separate',()=>{
  const {walkIntervals}=setup();
  const pts=[0,10,610,690,700].map((s,i)=>({at:new Date(s*1000).toISOString(),segmentStart:i===2||i===3}));
  const rec={started_at:pts[0].at,ended_at:pts.at(-1).at,elapsed:100000};
  const old=walkIntervals(pts,rec);
  assert(old.inferred.has(2));
  assert.equal(Math.max(...old.intervals),80);
  assert.equal(walkIntervals(pts,{...rec,elapsed:700000}).pauses.size,0);
  assert.equal(walkIntervals(pts,{...rec,pauseFormat:1}).pauses.size,0);
  pts[2].resumed=true;
  const known=walkIntervals(pts,{...rec,pauseFormat:1});
  assert(known.pauses.has(2));
  assert(!known.inferred.size);
  assert.equal(Math.max(...known.intervals),80);
});

function assistedFix(m,sec,speed,motionSpeed,accuracy=15) {
  const f=fix(m,sec,speed,accuracy);
  Object.assign(f.coords,{motionSpeed,speedAccuracy:.9});
  return f;
}
test('motion assistance limits noisy speed while preserving a real sustained pace change',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  for(let i=0;i<40;i++){
    const m=i<=20?5*i:100+10*(i-20);
    gpsOnPoint(assistedFix(m,i*4,i%2?3.73:.62,i<=20?1.25:2.5));
  }
  const a=trackAnalysis(GPS.points);
  assert(a.speeds.slice(2,16).every(s=>s>3.5&&s<5.5));
  assert(a.speeds.slice(26).every(s=>s>8&&s<10));
  assert(Math.abs(GPS.distanceM-290)<.1);
});
test('three stationary minutes do not accrue drift or allow a jump on the first step',()=>{
  const {GPS,gpsOnPoint}=setup();
  gpsOnPoint(assistedFix(0,0,1,1));
  for(let i=1;i<=180;i++)gpsOnPoint(assistedFix(i%2?12:-10, i, 2,0));
  assert.equal(GPS.distanceM,0);
  gpsOnPoint(assistedFix(18,181,3,1));
  assert.equal(GPS.distanceM,0);
  gpsOnPoint(assistedFix(5,185,1,1));
  assert(Math.abs(GPS.distanceM-5)<.01);
});
test('resuming 82m away does not count the gap or carry over motion state',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  gpsOnPoint(assistedFix(0,0,1,1));
  gpsOnPoint(assistedFix(5,4,1,1));
  gpsOnPoint(assistedFix(6,6,0,0));
  GPS.breakSegment=true;
  gpsOnPoint(assistedFix(87,1180,1,undefined));
  assert(GPS.points.at(-1).resumed);
  assert.equal(GPS.motionState,null);
  gpsOnPoint(assistedFix(92,1184,1,undefined));
  assert(Math.abs(GPS.distanceM-10)<.01);
  assert.equal(trackAnalysis(GPS.points).speeds[2],null);
});

test('a sniff stop stays continuous, adds no distance and never becomes a GPS outage',()=>{
  const {GPS,gpsOnPoint,trackAnalysis,walkIntervals}=setup();
  gpsOnPoint(assistedFix(0,0,1,1));
  gpsOnPoint(assistedFix(5,5,1,1));
  for(let i=6;i<=96;i++) gpsOnPoint(assistedFix(i%2?16:-6,i,2,0));
  const saved=JSON.parse(JSON.stringify(GPS.points));
  assert.equal(saved.length,4);
  assert.equal(trackAnalysis(saved).stops.get(3),90);
  assert(Math.abs(GPS.distanceM-5)<.01);
  gpsOnPoint(assistedFix(10,101,1,1));
  const analysis=trackAnalysis(GPS.points);
  assert.equal(analysis.breaks.length,0);
  assert.equal(analysis.speeds[3],0);
  assert.equal(analysis.speeds[4],3.6);
  assert(Math.abs(GPS.distanceM-10)<.01);
  assert.equal(Math.max(...walkIntervals(GPS.points,{}).intervals),5);
});
test('a GPS loss at the same location is not a stop, even when both readings say still',()=>{
  const {GPS,gpsOnPoint,trackAnalysis}=setup();
  gpsOnPoint(assistedFix(0,0,0,0));
  gpsOnPoint(assistedFix(0,90,0,0));
  const a=trackAnalysis(GPS.points);
  assert.equal(a.breaks.length,1);
  assert.equal(a.stops.size,0);
});
test('weak fixes cannot turn a walking pace into a 48 metre sidestep in nine seconds',()=>{
  const {GPS,gpsOnPoint}=setup();
  gpsOnPoint(fix(0,0,1,14));
  gpsOnPoint(fix(48,9,1,14));
  gpsOnPoint(fix(10,10,1,14));
  assert(Math.abs(GPS.distanceM-10)<.01);
});
test('web fixes without native motion can record a stop but never bridge a lock-screen gap',()=>{
  for (const speed of [0,null]) {
    const {GPS,gpsOnPoint,trackAnalysis}=setup();
    gpsOnPoint(fix(0,0,1,12));
    for(let i=1;i<=31;i+=3) gpsOnPoint(fix(i%2?1:-1,i,speed,12));
    gpsOnPoint(fix(5,36,1,12));
    gpsOnPoint(fix(5,96,speed,12));
    const a=trackAnalysis(GPS.points);
    assert.deepEqual([...a.stops.values()],[30]);
    assert.equal(a.breaks.length,1);
    assert(Math.abs(GPS.distanceM-5)<.01);
  }
});
