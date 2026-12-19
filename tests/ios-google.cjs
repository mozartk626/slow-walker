// Test the bundled Supabase SDK and owner switching without accessing any real accounts.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const path = require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(6000);
    const errors=[], exchanges=[], queries=[];
    const user={id:'test-owner',email:'walker@example.invalid',user_metadata:{full_name:'Walker'}};
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const request=route.request(), url=new URL(request.url());
      if(url.hostname==='walk.test')return route.fulfill({path:path.join(process.cwd(),'www',url.pathname)});
      if(!url.hostname.endsWith('.supabase.co')) return route.abort();
      const respond=json=>route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
      if(url.pathname==='/auth/v1/token'){
        const body=request.postDataJSON();
        exchanges.push([url.searchParams.get('grant_type'),body.auth_code,createHash('sha256').update(body.code_verifier).digest('base64url')]);
        return respond({user,access_token:'mock',refresh_token:'mock',token_type:'bearer',expires_in:3600});
      }
      if(url.pathname==='/auth/v1/user')return respond(user);
      const table=url.pathname.split('/').at(-1);
      queries.push([table,url.searchParams.get(table==='profiles'?'id':'user_id')]);
      if(table==='profiles')return respond([{id:user.id,dog_name:'Adagio',dog_weight:23,dog_sex:'female'}]);
      if(table==='tracks')return respond([{id:42,minutes:53,distance_m:1300,started_at:'2026-12-16T10:19:00Z',ended_at:'2026-12-16T11:12:00Z'}]);
      return respond([]);
    });
    await page.addInitScript(()=>{
      window.challenges=[];
      window.Capacitor={Plugins:{WalkAuth:{async google({challenge}){
        challenges.push(challenge);
        if(challenges.length===1)throw new Error('已取消登录');
        return {code:'test-code'};
      }}}};
    });
    await page.goto('https://walk.test/index.html');
    await page.click('[data-ob-skip]');
    await page.evaluate(()=>TrackStore.saveLocal({id:'guest-only',points:[]}));
    await page.click('[data-tab=profile]');
    await page.click('[data-options]');await page.click('[data-account]');
    await page.click('[data-gmail]');
    await page.waitForFunction(()=>challenges.length===1 && !document.querySelector('[data-gmail]').disabled);
    assert.equal(exchanges.length,0);
    assert.equal(await page.evaluate(()=>walkOwner()),'guest');
    await page.click('[data-gmail]');
    await page.waitForFunction(()=>account.user && !document.querySelector('#sheet.open'));
    const challenges=await page.evaluate(()=>window.challenges);
    assert.notEqual(challenges[0],challenges[1]);
    assert.deepEqual(exchanges,[['pkce','test-code',challenges[1]]]);
    const check=async()=>{
      await page.waitForFunction(()=>journal.profile?.dog_name==='Adagio' && trackList.length===1);
      await page.click('[data-tab=profile]');
      assert.equal(await page.innerText('.dog-name'),'Walker & Adagio');
      assert.doesNotMatch(await page.innerText('.dog-card'),/23|女孩/);
      assert.equal(await page.inputValue('#p-dog-weight'),'23');
      assert.equal(await page.getAttribute('#p-dog-sex-row .on','data-sex'),'female');
      assert.equal(await page.locator('[data-account]').count(),1);
      assert.deepEqual(await page.evaluate(()=>[walkOwner(),trackList[0].uid]),['test-owner','cloud-42']);
    };
    await check();
    await page.reload();
    await check();
    for(const table of ['profiles','tracks','walks'])assert(queries.some(([t,id])=>t===table&&id==='eq.test-owner'));
    assert.deepEqual(errors,[]);
    console.log('PASS Google cancellation, fresh PKCE, mock cloud profile & diary, guest isolation and relaunch');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
