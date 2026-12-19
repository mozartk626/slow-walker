/* =========================================================
   account.js — 账号层（Supabase 版）
   ---------------------------------------------------------
   设计原则：
   1. 邮箱验证码登录（6 位数字，不需要密码）
   2. 记录存 Supabase，按 user_id 隔离，RLS 强制
   3. 本地与云端取并集：谁都不会被抹掉
   4. 配置缺失或连不上时，明确降级为本机模式，绝不假装成功
   ========================================================= */

const account = {
  status: 'unknown',   // 'unknown' | 'signed-out' | 'signed-in' | 'offline' | 'pending'
  user: null,
  pending: null,       // 注册了但等邮箱确认时，记下邮箱
  sb: null,
  syncState: 'idle',   // 'idle' | 'syncing' | 'synced' | 'error' | 'local'
  lastSync: null,
  error: null
};

/* ---------------- 配置 ---------------- */
function cloudConfig() {
  const c = window.WALK_SUPABASE;
  if (!c || !c.url || !c.anonKey) return null;
  return c;
}

/* ---------------- 初始化 ---------------- */
// Credentials from the old sign-up flow must never persist.
try { localStorage.removeItem('walk:pendingPw'); } catch {}

function accountName(user) {
  const meta = user?.user_metadata || {};
  return [meta.nickname,meta.full_name,meta.name].find(v=>typeof v === 'string' && v.trim())?.trim() || '';
}

async function switchWalkOwner() {
  const owner = walkOwner();
  document.querySelector('#onboarding')?.remove();
  document.querySelector('#home-picker')?.remove();
  document.querySelectorAll('dialog.finds[open]').forEach(d=>d.close());
  Object.assign(journal, { profile: null, walks: [], spots: [], loaded: false });
  setHere({state:'idle'});
  ROUTES.splice(0, ROUTES.length, ...ROUTES_SEED);
  trackList = []; localPendingCount = 0;
  Object.assign(state, { visited: new Set(store.get('visited', [])), picked: null,
    favorites: new Set(store.get('favorites', [])), preferences: store.get('preferences', []),
    filters: new Set(), range: 'all', minutes: 0, mood: null, homeMode:false, homeWeather:null, locating:false, onlySaved: false,
    weather: null, wxState: 'loading', tab: 'today', route: null });
  applyHome();
  render();
  loadWeather();
  $('.shell').inert = $('.tabbar').inert = false;
  await Promise.allSettled([loadWalks(), loadProfile(), Routes.refresh(), loadTrackList(), pullVisited()]);
  if (owner === walkOwner()) {
    render();
    retryTracks();
    if (account.user && !journal.profile?.dog_name && !localDogName()) startOnboarding();
  }
}

async function initAccount() {
  const cfg = cloudConfig();

  if (!cfg) {
    account.status = 'offline';
    account.syncState = 'local';
    return account;
  }

  try {
    if (typeof supabase === 'undefined' || !supabase.createClient) {
      throw new Error('SDK 未加载');
    }
    account.sb = supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !window.nativeWalk, flowType: window.nativeWalk ? "pkce" : "implicit" }
    });

    // OAuth 回跳时 URL 带 ?code=...，先把它换成本地 session
    if (window.location.search.includes('code=') ||
        window.location.hash.includes('access_token')) {
      try { await account.sb.auth.getSession(); } catch {}
    }

    const { data, error } = await account.sb.auth.getSession();
    if (error) throw error;

    const s = data && data.session;
    if (s && s.user) {
      account.user = {
        id: s.user.id,
        email: s.user.email || '',
        nickname: accountName(s.user)
      };
      account.status = 'signed-in';
      store.set('pendingSignup', null);
      await switchWalkOwner();
      // OAuth 回来后把地址栏里的 code 清掉，别让它留在历史里
      if (window.location.search.includes('code=') || window.location.hash.includes('access_token')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else {
      // 之前注册过但还没确认的，记住这个状态，别让用户以为白注册了
      const pending = store.get('pendingSignup');
      if (pending && pending.email) {
        account.pending = pending;
        account.status = 'pending';
        account.syncState = 'local';
      } else {
        account.status = 'signed-out';
      }
    }
  } catch (e) {
    account.status = 'offline';
    account.syncState = 'local';
    account.error = uiText(String((e && e.message) || e));
  }
  return account;
}

/* ---------------- 邮箱 + 密码 ---------------- */
async function signInWithPassword(email, password) {
  if (!account.sb) throw new Error('云端未接上，暂时只能本机试用。');
  const { data, error } = await account.sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data || !data.user) throw new Error('登录失败。');

  account.user = {
    id: data.user.id,
    email: data.user.email || email,
    nickname: accountName(data.user)
  };
  account.status = 'signed-in';

  await switchWalkOwner();

  return account.user;
}

async function signUpWithPassword(email, password) {
  if (!account.sb) throw new Error('云端未接上，暂时只能本机试用。');
  const { data, error } = await account.sb.auth.signUp({ email, password });
  if (error) throw error;

  // 项目开了邮箱确认时，signUp 拿不到 session。
  // 这时候不算失败——账号确实建好了，只是还差一步确认。
  // 把邮箱记下来，显示「等你确认」的状态，本地记录继续攒着。
  if (!data.session) {
    const pending = { email: data.user?.email || email, at: new Date().toISOString() };
    store.set('pendingSignup', pending);

    account.pending = pending;
    account.status = 'pending';
    account.syncState = 'local';
    return pending;
  }

  account.user = {
    id: data.user.id,
    email: data.user.email || email,
    nickname: ''
  };
  account.status = 'signed-in';
  store.set('pendingSignup', null);
  await switchWalkOwner();
  return account.user;
}

async function signOut() {
  if (account.sb) {
    try {
      const result = await account.sb.auth.signOut({ scope: 'local' });
      if (result?.error) throw result.error;
    } catch { alert(uiText('退出失败，请重试。')); return; }
  }
  account.user = null;
  account.pending = null;
  store.set('pendingSignup', null);
  account.status = account.sb ? 'signed-out' : 'offline';
  account.syncState = account.sb ? 'idle' : 'local';
  await switchWalkOwner();
}

/* ---------------- Google 登录（GIS 直连） ----------------
   不走 Supabase 的 /authorize 跳转。前端直接渲染 Google 按钮，
   拿到 ID token 后换 Supabase session。授权页显示 consent screen 的 App name。
   -------------------------------------------------------- */
function googleReady() {
  const cfg = cloudConfig();
  return !!(cfg && cfg.googleClientId && window.google && google.accounts && google.accounts.id);
}

async function signInWithGoogle() {
  const cfg = cloudConfig();
  if (!cfg || !cfg.googleClientId) throw new Error('Google 登录未配置。');
  if (!account.sb) throw new Error('云端未接上，暂时只能本机试用。');
  if (window.nativeWalk) {
    const plugin = window.Capacitor?.Plugins?.WalkAuth;
    if (!plugin) throw new Error('请更新 App 后再使用 Google 登录。');
    const auth = account.sb.auth;
    const { data, error } = await auth.signInWithOAuth({
      provider: 'google',
      options: { skipBrowserRedirect: true, redirectTo: 'com.ellencheng.slowwalker://auth/callback' }
    });
    if (error) throw error;
    const params = new URL(data.url).searchParams;
    if (params.get('code_challenge_method') !== 's256') throw new Error('无法开始安全登录，请更新 iOS 后重试。');
    const { code } = await plugin.google({challenge: params.get('code_challenge')});
    if (!code) throw new Error('Google 登录没有完成，请重试。');
    const result = await auth.exchangeCodeForSession(code);
    if (result.error || !result.data?.session) throw new Error('登录验证失败，请重新选择 Google 账号。');
    return finishGoogleLogin(result.data);
  }
  if (!googleReady()) throw new Error('Google 组件还没加载好，稍等一下再试。');

  // 隐藏手动表单，露出 Google 按钮
  const form = $('[data-auth-form]');
  const tabs = $('.auth-tabs');
  const host = $('#gsi-fallback');
  if (form) form.style.display = 'none';
  if (tabs) tabs.style.display = 'none';
  if (host) host.style.display = 'block';

  const idToken = await new Promise((resolve, reject) => {
    const host2 = document.getElementById('gsi-fallback');
    if (!host2) { reject(new Error(uiText('Google 登录容器不存在。'))); return; }
    host2.innerHTML = '';

    google.accounts.id.initialize({
      client_id: cfg.googleClientId,
      callback: resp => {
        if (resp && resp.credential) resolve(resp.credential);
        else reject(new Error(uiText('Google 没有返回凭据。')));
      },
      auto_select: false,
      cancel_on_tap_outside: false
    });

    google.accounts.id.renderButton(host2, {
      type: 'standard', theme: 'filled_black', size: 'large',
      text: 'continue_with', shape: 'rectangular', width: 320
    });

    setTimeout(() => reject(new Error(uiText('没有完成 Google 登录。'))), 120000);
  });

  if (form) form.style.display = '';
  if (tabs) tabs.style.display = '';
  if (host) host.style.display = 'none';

  const { data, error } = await account.sb.auth.signInWithIdToken({
    provider: 'google',
    token: idToken
  });
  if (error) throw error;
  return finishGoogleLogin(data);
}

async function finishGoogleLogin(data) {
  if (!data?.user?.id) throw new Error('登录失败。');
  account.user = {
    id: data.user.id,
    email: data.user.email || '',
    nickname: accountName(data.user)
  };
  account.status = 'signed-in';
  store.set('pendingSignup', null);

  await switchWalkOwner();
  return account.user;
}

/* ---------------- 同步 ---------------- */
async function pullVisited() {
  const owner = walkOwner();
  if (!account.sb || !account.user) return;
  account.syncState = 'syncing';
  try {
    const { data, error } = await account.sb
      .from('visits')
      .select('route_id')
      .eq('user_id', account.user.id);

    if (error) throw error;

    if (owner !== walkOwner()) return;
    const remote = new Set((data || []).map(r => r.route_id));
    const merged = new Set([...state.visited, ...remote]);
    state.visited = merged;
    store.set('visited', [...merged]);

    const missing = [...merged].filter(id => !remote.has(id));
    if (missing.length) { await pushVisits(missing); return; }

    account.syncState = 'synced';
    account.lastSync = new Date();
  } catch (e) {
    account.syncState = 'error';
    account.error = uiText(String((e && e.message) || e));
  }
}

async function pushVisits(routeIds) {
  if (!account.sb || !account.user || !routeIds.length) return;
  try {
    const today = todayISO();
    const rows = routeIds.map(id => ({
      user_id: account.user.id,
      route_id: id,
      walked_on: today
    }));
    const { error } = await account.sb
      .from('visits')
      .upsert(rows, { onConflict: 'user_id,route_id' });
    if (error) throw error;
    account.syncState = 'synced';
    account.lastSync = new Date();
  } catch (e) {
    account.syncState = 'error';
    account.error = uiText(String((e && e.message) || e));
  }
}

async function toggleVisited(routeId) {
  const adding = !state.visited.has(routeId);
  if (adding) state.visited.add(routeId);
  else state.visited.delete(routeId);
  store.set('visited', [...state.visited]);

  if (!account.sb || !account.user) return;

  try {
    if (adding) {
      await pushVisits([routeId]);
    } else {
      const { error } = await account.sb
        .from('visits')
        .delete()
        .eq('user_id', account.user.id)
        .eq('route_id', routeId);
      if (error) throw error;
      account.syncState = 'synced';
      account.lastSync = new Date();
    }
  } catch (e) {
    account.syncState = 'error';
    account.error = uiText(String((e && e.message) || e));
  }
}

/* ---------------- 登录面板 ---------------- */
let authMode = 'signin';   // 'signin' | 'signup'

function openAuth(mode) {
  if (GPS.active && !account.user) { alert(uiText('请先结束这趟散步，再登录其他账号。')); return; }
  if (mode === 'signin' || mode === 'signup') authMode = mode;
  const sheet = $('#sheet');
  const offline = account.status === 'offline';
  const signedIn = account.status === 'signed-in';
  const pending = account.status === 'pending';

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="${uiText('返回')}">${icon('back')}</button>
      <p class="sheet-title">${signedIn ? uiText('账号与同步') : pending ? uiText('确认邮箱') : authMode === 'signup' ? uiText('注册') : uiText('登录')}</p>
      <span style="width:34px"></span>
    </div>
    ${signedIn ? authProfileHTML() : pending ? authPendingHTML() : authFormHTML(offline)}
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';
  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);

  if (signedIn) {
    const out = $('[data-signout]', sheet);
    if (out && GPS.active) {
      out.disabled = true;
      out.textContent = uiText('结束散步后可退出登录');
    } else if (out) out.onclick = async () => { await signOut(); closeSheet(); render(); };
    const done = $('[data-done]', sheet);
    if (done) done.onclick = closeSheet;
    return;
  }

  if (pending) {
    const done = $('[data-done]', sheet);
    if (done) done.onclick = closeSheet;
    const retry = $('[data-retry]', sheet);
    if (retry) retry.onclick = () => {
      account.pending = null;
      store.set('pendingSignup', null);
      account.status = 'signed-out';
      openAuth('signin');
    };
    return;
  }

  const form = $('[data-auth-form]', sheet);
  if (!form) return;

  // 顶部 登录 / 注册 切换
  $$('[data-mode]', sheet).forEach(tab => {
    tab.onclick = () => {
      const m = tab.dataset.mode;
      if (m === authMode) return;
      authMode = m;
      openAuth();
    };
  });

  // Google 一键登录
  const gmailBtn = $('[data-gmail]', sheet);
  if (gmailBtn) gmailBtn.onclick = async () => {
    const err = $('#auth-err', form);
    if (err) err.textContent = '';
    gmailBtn.disabled = true;
    const span = $('span', gmailBtn);
    const old = span ? span.textContent : '';
    if (span) span.textContent = uiText('正在连接…');
    try {
      await signInWithGoogle();
      closeSheet();
      render();
    } catch (e) {
      const m = String((e && e.message) || e);
      if (err) err.textContent = /没有完成|closed|取消/i.test(m) ? '' : friendlyAuthError(e);
      gmailBtn.disabled = false;
      if (span) span.textContent = old || uiText('用 Google 继续');
    }
  };

  const isSignup = authMode === 'signup';
  const submitLabel = isSignup ? uiText('注册') : uiText('登录');
  const busyLabel = isSignup ? uiText('注册中…') : uiText('登录中…');

  form.onsubmit = async e => {
    e.preventDefault();
    const email = $('#auth-email', form).value.trim();
    const pw = $('#auth-pw', form).value;
    const err = $('#auth-err', form);
    const btn = $('[data-submit]', form);
    err.textContent = '';

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      err.textContent = uiText('邮箱看起来不对。');
      return;
    }
    if (pw.length < 6) {
      err.textContent = uiText('密码至少 6 位。');
      return;
    }

    btn.disabled = true;
    btn.textContent = busyLabel;

    if (isSignup) {
      /* ---------- 注册 ---------- */
      try {
        const res = await signUpWithPassword(email, pw);
        if (res && res.email) {
          // 账号建好了但需要邮箱确认（目前不会走到，留作兜底）
          openAuth();
        } else {
          closeSheet(); render();
        }
      } catch (ex) {
        const raw = String((ex && ex.message) || '');
        if (/already registered|already exists|user already/i.test(raw)) {
          err.innerHTML = english() ? 'Already registered. <a href="#" data-tosignin>Sign in</a>' : '这个邮箱已经注册过了。<a href="#" data-tosignin style="color:var(--brick)">直接登录</a>';
          const l = $('[data-tosignin]', err);
          if (l) l.onclick = ev => { ev.preventDefault(); authMode = 'signin'; openAuth(); };
        } else {
          err.textContent = friendlyAuthError(ex);
        }
        btn.disabled = false; btn.textContent = submitLabel;
      }
      return;
    }

    /* ---------- 登录 ---------- */
    try {
      await signInWithPassword(email, pw);
      closeSheet();
      render();
    } catch (ex) {
      const raw = String((ex && ex.message) || '');
      if (/invalid login|invalid credentials/i.test(raw)) {
        err.innerHTML = english() ? 'Incorrect email or password. <a href="#" data-tosignup>Create an account</a>' : '邮箱或密码不对。还没有账号？<a href="#" data-tosignup style="color:var(--brick)">用这个邮箱注册</a>';
        const link = $('[data-tosignup]', err);
        if (link) link.onclick = ev => {
          ev.preventDefault();
          authMode = 'signup';
          openAuth();
        };
      } else {
        err.textContent = friendlyAuthError(ex);
      }
      btn.disabled = false;
      btn.textContent = submitLabel;
    }
  };
}

/* 注册了但还在等确认时，用存下的邮箱 + 密码再试一次 */
function authFormHTML(offline) {
  const isSignup = authMode === 'signup';
  const submitLabel = isSignup ? uiText('注册') : uiText('登录');

  return `
    <div class="detail-hero" style="padding-bottom:12px">
      <h2 style="font-family:var(--serif);font-size:26px;font-weight:400">Slow <i style="color:var(--brick);font-style:italic">Walk</i></h2>
      <p>${english()?'Sign in to sync walks and notes in Profile. Photos stay on this device. Guest walks remain separate.':'登录后可在「我的」里同步轨迹和日记。照片留在本机，访客记录不会自动合并。'}</p>
    </div>

    ${offline ? `
    <div class="section">
      <div class="note-box caution">${icon('alert')}<span><b>${english()?'Cloud unavailable.':'云端还没接上。'}</b>
      ${english()?'Sign-in unavailable. Clearing browser data removes local walks.':'登录暂时不可用。清除浏览器数据会移除本机记录。'}</span></div>
    </div>` : ''}

    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab ${isSignup ? '' : 'on'}" data-mode="signin"
              role="tab" aria-selected="${!isSignup}" ${offline ? 'disabled' : ''}>${uiText('登录')}</button>
      <button type="button" class="auth-tab ${isSignup ? 'on' : ''}" data-mode="signup"
              role="tab" aria-selected="${isSignup}" ${offline ? 'disabled' : ''}>${uiText('注册')}</button>
    </div>

    <div class="auth-gmail-wrap">
      <button type="button" class="btn gmail full" data-gmail
              data-label="${uiText('用 Google 继续')}" ${offline ? 'disabled' : ''}>
        <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
          <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12.1c-.2 2-1.5 5-4.4 7l6.7 5.2c4-3.7 6.7-9.2 6.7-15.8Z"/>
          <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-6.9-5.4c-1.9 1.3-4.4 2.2-7.6 2.2-5.8 0-10.7-3.8-12.5-9.1l-7.2 5.5C8 41.4 15.4 46 24 46Z"/>
          <path fill="#FBBC05" d="M11.5 28.4c-.5-1.4-.7-2.9-.7-4.4s.3-3 .7-4.4l-7.2-5.5C2.8 17 2 20.4 2 24s.8 7 2.3 9.9l7.2-5.5Z"/>
          <path fill="#EA4335" d="M24 10.5c3.3 0 6.2 1.1 8.5 3.3l6.3-6.3C34.9 3.9 29.9 2 24 2 15.4 2 8 6.6 4.3 14.1l7.2 5.5c1.8-5.3 6.7-9.1 12.5-9.1Z"/>
        </svg>
        <span>${uiText('用 Google 继续')}</span>
      </button>
      <div id="gsi-fallback" style="display:none;margin-top:10px"></div>
      <p class="auth-or"><span>${uiText('或者用邮箱密码')}</span></p>
    </div>

    <form data-auth-form class="auth-form" novalidate>
      <label class="field">
        <span>${uiText('邮箱')}</span>
        <input id="auth-email" type="email" inputmode="email" autocomplete="email"
               placeholder="you@example.com" ${offline ? 'disabled' : ''}>
      </label>

      <label class="field">
        <span>${uiText('密码')}</span>
        <input id="auth-pw" type="password"
               autocomplete="${isSignup ? 'new-password' : 'current-password'}"
               placeholder="${uiText('至少 6 位')}" ${offline ? 'disabled' : ''}>
        ${isSignup ? `<span class="field-hint">${uiText('请使用独立密码。')}</span>` : ''}
      </label>

      <p class="auth-err" id="auth-err" role="alert"></p>

      <button class="btn primary full" data-submit type="submit" ${offline ? 'disabled' : ''}>
        ${submitLabel}
      </button>
    </form>

    <div class="section">
      <div class="note-box info">${icon('info')}<span>${isSignup
        ? english()?'If you receive a verification email, confirm it before signing in.':'若收到验证邮件，请先确认邮箱再登录。'
        : english()?'New here? Choose Sign up above.':'已经有账号就直接登录。第一次来？点上面的「注册」。'}</span></div>
    </div>`;
}

function authProfileHTML() {
  const u = account.user || {};
  const synced = account.syncState === 'synced';
  const last = account.lastSync
    ? account.lastSync.toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: false })
    : null;

  return `
    <div class="detail-hero">
      <h2 style="font-family:var(--serif);font-size:26px;font-weight:400">${escapeHTML(walkerName() || uiText('已登录'))}</h2>
      <p>${escapeHTML(u.email || '')}</p>
    </div>

    <div class="section">
      <div class="note-box ${synced ? 'info' : 'caution'}">${icon(synced ? 'check' : 'alert')}
        <span>${english() ? (synced ? 'Walked routes synced'+(last?' · '+last:'') : 'Sync failed. Saved on this device. We’ll try again.') : synced
          ? `已走路线标记已同步${last ? `，最近一次 ${last}` : ''}。`
          : `同步没成功：${account.error || uiText('未知原因')}。记录还在本机，下次会再试。`}</span>
      </div>
    </div>

    <div class="section">
      <h3>${uiText('账号与同步')}</h3>
      <div class="timeline">
        <div class="tl-item">
          <p class="tl-name">${english()?`Routes walked · ${state.visited.size}`:`已走过 ${state.visited.size} 条路线`}</p>
          <p class="tl-note">${english()?'Turn on automatic sync in Profile for GPS tracks and notes. Photos stay on this device.':'可在「我的」开启自动同步 GPS 轨迹和日记，散步照片仅保存在本机。'}</p>
        </div>
      </div>
    </div>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn full" data-done>${uiText('完成')}</button>
      <button class="btn ghost full" data-signout>${uiText('退出登录')}</button>
    </div>`;
}

function authPendingHTML() {
  const email = (account.pending && account.pending.email) || uiText('你的邮箱');
  return `
    <div class="detail-hero" style="padding-bottom:8px">
      <h2>${uiText('账号建好了')}</h2>
      <p>${english()?'Confirm your email':'还差最后一步：确认'} ${escapeHTML(email)}</p>
    </div>

    <div class="section">
      <div class="note-box caution">${icon('alert')}<span><b>${uiText('现在需要点一下邮件里的确认链接。')}</b>
      ${uiText('确认后请重新输入邮箱和密码登录。')}</span></div>
    </div>

    <div class="section">
      <h3>${uiText('这段时间你的记录')}</h3>
      <div class="timeline">
        <div class="tl-item">
          <p class="tl-name">${english()?`Saved routes on this device · ${state.visited.size}`:`本机已经记下 ${state.visited.size} 条路线`}</p>
          <p class="tl-note">${uiText('访客记录保留在这台设备上，登录后分开显示。')}</p>
        </div>
      </div>
    </div>

    <p class="auth-err" id="auth-err" role="alert"></p>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn primary full" data-retry>${uiText('已确认，去登录')}</button>
      <button class="btn ghost full" data-done>${uiText('先不用了')}</button>
    </div>`;
}

function friendlyAuthError(e) {
  const m = String((e && e.message) || e || '');
  if (/rate|too many|429|email rate limit/i.test(m)) return uiText('邮件发得太频繁了，等一两分钟再试。');
  if (/invalid login|invalid credentials/i.test(m)) return uiText('邮箱或密码不对。');
  if (/already registered|already exists|user already/i.test(m)) return uiText('这个邮箱已经注册过了，直接登录。');
  if (/password.*(short|least|6)/i.test(m)) return uiText('密码至少 6 位。');
  if (/network|fetch|failed to fetch/i.test(m)) return uiText('网络不通，检查一下再试。');
  if (/email.*confirm|not confirmed/i.test(m)) return uiText('邮箱还没确认，找管理员确认一下。');
  return uiText(m) || uiText('出了点问题，再试一次。');
}
