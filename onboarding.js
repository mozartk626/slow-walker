/* Slow Walker · onboarding
   首次打开或 localStorage walk:onboard !== 'done' 时弹出。
   不依赖登录：资料先存本地，登录后随 profile 同步。

   流程：欢迎 → 常用出发地（可跳过）→ 狗狗的名字和称呼
*/

(function () {
  const OB_KEY = 'walk:onboard';
  function shouldShow() {
    try { return localStorage.getItem(OB_KEY) !== 'done'; } catch { return true; }
  }

  function setDone() {
    try { localStorage.setItem(OB_KEY, 'done'); } catch {}
  }

  function saveLocal(patch) {
    try {
      if (patch.dog_name) localStorage.setItem('walk:dog_name', patch.dog_name);
      if (patch.dog_sex) localStorage.setItem('walk:dog_sex', patch.dog_sex);
      if (patch.home_label) localStorage.setItem('walk:home', patch.home_label);
      if (patch.home_lat != null) localStorage.setItem('walk:home_lat', String(patch.home_lat));
      if (patch.home_lng != null) localStorage.setItem('walk:home_lng', String(patch.home_lng));
    } catch {}
  }

  function obRoot() {
    let el = document.getElementById('onboarding');
    if (!el) {
      el = document.createElement('div');
      el.id = 'onboarding';
      el.className = 'onboarding';
      document.body.appendChild(el);
    }
    return el;
  }

  /* ---------- 1. 欢迎 ---------- */
  function renderWelcome() {
    obRoot().innerHTML = `
      <div class="ob-step ob-welcome">
        <div class="ob-art"><img src="art/welcome.webp" alt="Adagio 在树荫下追着一只小黄蝶"></div>
        <div class="ob-body">
          <div class="ob-logo">Slow <i>Walker</i></div>
          <h1 class="ob-title">今天，跟着鼻子走。</h1>
          <p class="ob-sub">我是 Adagio。散步时，我总想多闻一会儿。你和狗狗呢？挑一条路，记下你们今天的小发现。</p>
          <button class="ob-cta" data-ob-next>设置我的散步偏好</button>
          <button class="ob-skip" data-ob-skip>先看看新加坡的路线</button>
        </div>
      </div>`;
    $('[data-ob-next]', obRoot()).onclick = renderHome;
    $('[data-ob-skip]', obRoot()).onclick = close;
  }

  /* ---------- 2. 选择出发地 ---------- */
  function renderHome() {
    const savedLabel = (() => { try { return localStorage.getItem('walk:home') || ''; } catch { return ''; } })();
    const savedLat = Number(localStorage.getItem('walk:home_lat'));
    const savedLng = Number(localStorage.getItem('walk:home_lng'));

    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 1 / 2</p>
          <h2 class="ob-title">通常从哪里出发？</h2>
          <p class="ob-sub">选一个常去的街区或公园，方便查看新加坡天气和路线距离。无需填写住址。</p>

          <div class="ob-home-box">
            <div class="ob-home-state" id="ob-home-state">
              <span class="ob-home-dot"></span>
              <span>选择出发地</span>
            </div>
            <div class="ob-home-actions" id="ob-home-actions"></div>
            <div class="ob-home-search" id="ob-home-search" hidden>
              <input id="ob-home-q" type="search" placeholder="输入地名，例如 Tanglin / 东海岸" autocomplete="off">
              <div class="ob-home-results" id="ob-home-results"></div>
            </div>
          </div>

          <button class="ob-cta" data-ob-next>就用这里，继续</button>
          <button class="ob-skip" data-ob-later>暂不设置地点</button>
        </div>
      </div>`;

    const stateEl = document.getElementById('ob-home-state');
    const actionsEl = document.getElementById('ob-home-actions');
    const searchEl = document.getElementById('ob-home-search');
    const qEl = document.getElementById('ob-home-q');
    const resultsEl = document.getElementById('ob-home-results');
    const nextBtn = $('[data-ob-next]', obRoot());

    $('[data-ob-later]', obRoot()).onclick = renderName;
    nextBtn.onclick = () => {
      if (!home) return;
      saveLocal({ home_label: home.label, home_lat: home.lat, home_lng: home.lng });
      renderName();
    };
    let home = null;   // 用户确认过的位置

    /* 把状态行画成「已选 / 待确认」 */
    const paint = (label, kind) => {
      const dot = kind === 'pending' ? '' : (kind === 'warn' ? ' warn' : ' ok');
      stateEl.innerHTML = `<span class="ob-home-dot${dot}"></span><span>${escapeHTML(label)}</span>`;
    };

    /* 用户确认了一个位置 */
    const confirm = (label, lat, lng) => {
      home = { label, lat, lng };
      paint(label, 'ok');
      actionsEl.innerHTML = `<button type="button" class="ob-home-change" data-ob-change>不是我这里，改一下</button>`;
      $('[data-ob-change]', actionsEl).onclick = openSearch;
      searchEl.hidden = true;
      nextBtn.disabled = false;
    };

    /* 打开搜索：用户可以自己填地名 */
    const openSearch = () => {
      searchEl.hidden = false;
      resultsEl.innerHTML = '';
      qEl.value = '';
      setTimeout(() => qEl.focus(), 60);
      nextBtn.disabled = true;
      paint('自己填一个位置', 'pending');
    };

    /* Nominatim 搜地名 */
    let searchTimer = null;
    const doSearch = async () => {
      const q = (qEl.value || '').trim();
      if (q.length < 2) { resultsEl.innerHTML = ''; return; }
      resultsEl.innerHTML = `<p class="ob-home-tip">正在找…</p>`;
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`,
          { headers: { 'Accept': 'application/json' } }
        );
        const list = await r.json();
        if (!Array.isArray(list) || !list.length) {
          resultsEl.innerHTML = `<p class="ob-home-tip">没找到，换个说法试试（例如加个城市名）</p>`;
          return;
        }
        resultsEl.innerHTML = list.map((it, i) => {
          const main = (it.display_name || '').split(',').slice(0, 2).join(' · ');
          return `<button type="button" class="ob-home-result" data-i="${i}">
            <b>${escapeHTML(main)}</b>
            <span>${escapeHTML((it.display_name || '').split(',').slice(2, 4).join(', '))}</span>
          </button>`;
        }).join('');
        $$('[data-i]', resultsEl).forEach(b => {
          b.onclick = () => {
            const it = list[Number(b.dataset.i)];
            const main = (it.display_name || '').split(',').slice(0, 2).join(' · ');
            confirm(main, Number(it.lat), Number(it.lon));
          };
        });
      } catch {
        resultsEl.innerHTML = `<p class="ob-home-tip">网络没通，先跳过也行</p>`;
      }
    };
    qEl.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(doSearch, 420);
    });

    /* 已经存过就不再问，直接显示并允许改 */
    if (savedLabel && savedLat && savedLng) {
      confirm(savedLabel, Number.isFinite(savedLat) ? savedLat : null, Number.isFinite(savedLng) ? savedLng : null);
      return;
    }

    // 只有点「用我现在的位置」才请求权限。
    paint('选择出发地', 'pending');
    actionsEl.innerHTML = `
      ${navigator.geolocation ? `<button type="button" class="ob-home-change" data-ob-locate>用我现在的位置</button>` : ''}
      <button type="button" class="ob-home-change" data-ob-search>自己填一个</button>`;
    nextBtn.disabled = true;

    const locateBtn = $('[data-ob-locate]', actionsEl);
    if (locateBtn) locateBtn.onclick = () => {
      locateBtn.disabled = true;
      locateBtn.textContent = '正在取位置…';
      paint('正在取你现在的位置…', 'pending');
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          let label = '当前位置';
          try {
            const r = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
              { headers: { 'Accept': 'application/json' } }
            );
            const j = await r.json();
            const a = (j && j.address) || {};
            const road = a.road || a.pedestrian || a.neighbourhood || a.suburb;
            const area = a.suburb || a.neighbourhood || a.city_district || a.town;
            const parts = [road, area].filter(Boolean);
            if (parts.length) label = parts.join(' · ');
            else if (j && j.display_name) label = j.display_name.split(',').slice(0, 2).join(' · ');
          } catch {}
          confirm(label, lat, lng);
        },
        () => {
          // 拒绝了就退回默认位置，不报错、不拦路
          paint('暂时无法定位，可以搜索街区或跳过', 'warn');
          actionsEl.innerHTML = `
            <button type="button" class="ob-home-change" data-ob-search>自己填一个</button>`;
          const s2 = $('[data-ob-search]', actionsEl);
          if (s2) s2.onclick = openSearch;
          nextBtn.disabled = true;
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
      );
    };

    const searchBtn = $('[data-ob-search]', actionsEl);
    if (searchBtn) searchBtn.onclick = openSearch;

    stateEl.onclick = () => { if (!searchEl.hidden) return; openSearch(); };
  }

  /* ---------- 3. 名字和称呼 ---------- */
  function renderName() {
    const saved = (() => { try { return localStorage.getItem('walk:dog_name') || ''; } catch { return ''; } })();
    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 2 / 2</p>
          <h2 class="ob-title">你的狗狗叫什么？</h2>
          <p class="ob-sub">名字会出现在散步邀请和足迹里。也可以以后再填。</p>
          <label class="field"><span>名字（选填）</span>
            <input id="ob-name" type="text" maxlength="36" value="${escapeHTML(saved)}" placeholder="狗狗的名字">
          </label>
          <div class="chip-row" role="group" aria-label="怎么称呼狗狗">
            ${[['other','它'],['female','她'],['male','他']].map(([key,label]) =>
              `<button class="chip" data-pick="${key}">${label}</button>`).join('')}
          </div>
          <button class="ob-cta" data-ob-next>开始挑路线</button>
        </div>
      </div>`;
    let sex = localStorage.getItem('walk:dog_sex') || 'other';
    const buttons = $$('[data-pick]', obRoot());
    function select(value) {
      sex = value;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === sex)));
    }
    buttons.forEach(b => b.onclick = () => select(b.dataset.pick));
    select(sex);
    $('[data-ob-next]', obRoot()).onclick = () => {
      const name = $('#ob-name', obRoot()).value.trim();
      saveLocal({ dog_name: name, dog_sex: sex });
      close();
      applyHome();
      render();
      loadWeather();
    };
  }

  function close() {
    setDone();
    const el = obRoot();
    el.classList.add('ob-out');
    setTimeout(() => { el.remove(); }, 320);
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function $(s, r = document) { return r.querySelector(s); }
  function $$(s, r = document) { return [...r.querySelectorAll(s)]; }

  window.startOnboarding = function () {
    if (!shouldShow()) return;
    renderWelcome();
  };

  window.resetOnboarding = function () {
    try { localStorage.removeItem(OB_KEY); } catch {}
    startOnboarding();
  };

})();
