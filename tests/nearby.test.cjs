const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const geo=read('gps.js'), app=read('app.js'),ui=read('gps-ui.js');
const api={};
vm.runInNewContext(geo.slice(geo.indexOf('function haversineM'),geo.indexOf('function gpsElapsedMs'))+
  app.slice(app.indexOf('function pavementC'),app.indexOf('function rainRisk'))+
  ui.slice(ui.indexOf('function memoryKey'),ui.indexOf('function openMemories'))+read('nearby.js'),api);
const origin={lat:51.510123,lng:-0.120321};
const way={tags:{highway:'footway'},nodes:[1,2,3,4,1],geometry:[[0,0],[0,.002],[.001,.002],[.001,0],[0,0]].map(([x,y])=>({lat:origin.lat+x,lon:origin.lng+y}))};
test('loops close on shared nodes and reject inaccessible or disconnected paths',()=>{
  const loops=api.nearbyLoops([way],origin,500);
  assert(loops.length>0);
  assert(loops.every(l=>api.returnsNearStart(l.path)));
  for(const change of [{nodes:[1,2,3,4,5]},{tags:{...way.tags,dog:'no'}},{tags:{...way.tags,access:'private'}}]){
    assert.equal(api.nearbyLoops([{...way,...change}],origin,500).length,0);
  }
  assert.equal(api.footwayURL(origin),api.footwayURL({lat:51.51,lng:-.12}));
});
test('walking pattern resists one outlier and accepts only usable records',()=>{
  assert.equal(api.walkPattern([]).learned,false);
  assert.equal(api.walkPattern([24,26,150].map(minutes=>({minutes,distance_m:1300}))).minutes,26);
});
test('local calendar handles week and year boundaries',()=>{
  assert.equal(api.memoryKey('2027-01-03T23:59:00',true),'2026-12-28');
  assert.equal(api.memoryKey('2027-01-04T00:00:00',true),'2027-01-04');
  assert.equal(api.memoryKey('2027-01-03T23:59:00',false),'2027-01');
});
test('hourly comparison skips thunderstorms, unavailable hours and stale feeds',()=>{
  const now=Date.parse('2026-12-20T00:00:00Z'),t=now/1000;
  const data={utc_offset_seconds:19800,current:{time:t,temperature_2m:22,is_day:0},hourly:{
    time:[t,t+3600,t+7200,t+10800],weather_code:[0,95,1,1],temperature_2m:[22,20,24,23],
    precipitation_probability:[0,15,5,null],uv_index:[0,0,1,0]}};
  const w=api.hourlyWeather(data,now);
  assert.equal(w.rainRisk,1);
  assert.equal(api.forecastClock(w,w.best.at),'07:30');
  assert.equal(api.hourlyWeather(data,now+7200000),null);
});
