const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(extra={}) {
  const src=fs.readFileSync(__dirname+'/../gps.js','utf8');
  return vm.runInNewContext(src+`
    saveDraft = () => {};
    Object.assign(GPS,{active:true,breakSegment:true,lastFixAt:0});
    ({GPS,gpsOnPoint,trackAnalysis,loadTrackPoints,refreshGpsFix,paceRGB})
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
    {google:{maps:{Polyline:Layer,Marker:Layer,SymbolPath:{CIRCLE:0}}},WALK_BANDS:[{color:'blue'},{color:'green'}]});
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
  assert(GPS.points[1].segmentStart);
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
