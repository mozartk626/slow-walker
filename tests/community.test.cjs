const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function setup(extra={}){
  const geo=fs.readFileSync('gps.js','utf8');
  return vm.runInNewContext(geo.slice(geo.indexOf('function haversineM'),geo.indexOf('function gpsElapsedMs'))+
    fs.readFileSync('community.js','utf8')+'\nCommunity',{HOME:{configured:false},...extra});
}
const pos=m=>({lat:m/111195,lng:0,at:'private',speed:1.5});
test('route privacy hides both ends and home, excludes timing, never connects through redactions',()=>{
  const api=setup({HOME:{configured:true,...pos(550)}});
  const pts=Array.from({length:151},(_,i)=>pos(i*10));
  const path=api.clip(pts);
  assert(path.length>10);
  for(const p of path){
    assert.deepEqual(Object.keys(p),['lat','lng']);
    assert(p.lat*111195>750 && p.lat*111195<1300);
  }
  assert.equal(api.clip(pts.slice(0,35)).length,0);
  assert.equal(api.clip(pts,75,50).length,0);
  assert(api.clip(pts,65,81).length<path.length);
});
test('traces split at gaps, explicit restarts, and repeat visits to the start',()=>{
  const api=setup();
  const path=api.clip([...Array.from({length:101},(_,i)=>pos(i*10)),...Array.from({length:101},(_,i)=>pos(1000-i*10))]);
  assert(path.length>20);
  assert(path.every(p=>p.lat*111195>200));
  assert.equal(api.clip([pos(0),pos(300),pos(700),pos(1000)]).length,0);
  const points=Array.from({length:101},(_,i)=>({...pos(i*10),segmentStart:i===45}));
  assert(api.clip(points).every(p=>p.lat*111195>=449));
});
test('rich publishing validates schema before uploading and removes partial uploads',async()=>{
  const uploaded=[],removed=[];
  let ready=false;
  const table={select:()=>({limit:()=>({error:!ready})}),insert:()=>{throw Error('offline')}};
  const api=setup({account:{user:{id:'a'},sb:{from:()=>table}},walkOwner:()=>'a',GPS:{active:false},
    uploadPhoto:async()=>{uploaded.push('p');return 'p'},removePhoto:p=>removed.push(p)});
  await assert.rejects(api.publish({},[{},{}],'','a'),/upgrade/);
  assert.equal(uploaded.length,0);
  ready=true;
  await assert.rejects(api.publish({},[{},{}],'','a'),/offline/);
  assert.deepEqual(removed,uploaded);
});
test('photo links must belong to the posting account',()=>{
 const api=setup();
 const row={user_id:'user-1',photo_path:'user-1/spot-1.jpg',details:{images:['user-1/spot-1.jpg','user-2/spot-1.jpg','user-1/../spot-1.jpg','https://bad.example']}};
 assert.equal(api.paths(row).length,1);
});
