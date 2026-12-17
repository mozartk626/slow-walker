const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const {localWeather,bayScene,sgTime} = vm.runInNewContext(
  source.slice(source.indexOf('function pavementC'),source.indexOf('/* ---------------- scoring')) +
  '\n({localWeather,bayScene,sgTime})',{shortLabel:()=> 'Singapore'});
const home = {lat:1.30,lng:103.82};
const now=Date.parse('2026-12-17T17:05:00+08:00');
const stamp=minutes=>new Date(now+minutes*60000).toISOString();
const station=(value,minutes=-5,lat=1.31)=>({
  stations:[{id:'A',location:{latitude:lat,longitude:103.82}}],
  readings:[{timestamp:stamp(minutes),data:[{stationId:'A',value}]}]
});
const forecast=text=>({
  area_metadata:[{name:'Tanglin',label_location:{latitude:1.30,longitude:103.82}}],
  items:[{valid_period:{start:stamp(-30),end:stamp(90)},forecasts:[{area:'Tanglin',forecast:text}]}]
});
test('a wet forecast affects route advice without pretending rain was observed',()=>{
  const w=localWeather(home,[forecast('Thundery Showers'),station(28),null,station(0)],now);
  assert(w.rainRisk>0.5);
  assert.equal(bayScene(w,new Date(now)).image,'day');
  assert.equal(sgTime(w.rainAt),'17:00');
  assert.equal(sgTime(w.forecastEnd),'18:35');
  assert.equal(w.pavementC,null);
});
test('nearby rain overrides a dry forecast even if temperature is unavailable',()=>{
  const w=localWeather(home,[forecast('Fair'),null,null,station(0.2)],now);
  assert.equal(bayScene(w,new Date(now)).image,'rain');
  assert.equal(w.airC,null);
  assert(w.rainRisk>0.5);
});
test('old, distant or missing observations are not reported as dry',()=>{
  for(const gauge of [station(0,-21),station(0,-5,1.45),null]){
    const w=localWeather(home,[null,station(29),null,gauge],now);
    assert.equal(w.rainMm,null);
  }
  assert.equal(localWeather(home,[forecast('Rain'),station(31),null,station(0)],now+95*60000),null);
});
