const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {trend,day}=vm.runInNewContext(require('node:fs').readFileSync('radar.js','utf8')+'\nRadar');
const now=Date.parse('2026-12-16T00:03:00+08:00'),p={lat:1.3,lng:103.85};
function make(x,i){
  const n=480,mask=new Uint8Array(n*n);
  if(x!=null)for(let y=236;y<=244;y++)mask.fill(1,y*n+240+x,y*n+245+x);
  return {t:now-(2-i)*300000,n,mask,a:{longitude:103.25,latitude:1.9},b:{longitude:104.45,latitude:.7}};
}
test('rain edge moves consistently over ten minutes',()=>{
  assert.equal(trend([40,32,24].map(make),p,now),'in');
  assert.equal(trend([24,32,40].map(make),p,now),'out');
  assert.equal(trend([14,8,3].map(make),p,now),'near');
});
test('no motion claim on scattered, old, missing, reversing or stationary frames',()=>{
  for(const xs of [[null,null,null],[40,null,24],[40,32,42],[40,40,40],[80,30,22]])
    assert.equal(trend(xs.map(make),p,now),'');
  const frames=[40,32,24].map(make);
  assert.equal(trend(frames,p,now+13*60000),'');
  frames[1].t-=300000;
  assert.equal(trend(frames,p,now),'');
});
test('midnight uses Singapore dates even if the device is in a different zone',()=>{
  assert.equal(day(now),'2026-12-16');
  assert.equal(day(now-300000),'2026-12-15');
});
