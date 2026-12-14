/* Slow Walker · onboarding
   首次打开或 localStorage walk:onboard !== 'done' 时弹出。
   不依赖登录：资料先存本地，登录后随 profile 同步。

   流程：
     欢迎 → 家在哪 → 叫什么（自动判断她/他/它）→ 完成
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

  /* ---------- 从名字猜性别 ---------- */
  // 常见的母狗名（英文 / 中文）
  const FEMALE = new Set([
    'luna', 'bella', 'daisy', 'lucy', 'molly', 'sadie', 'chloe', 'maggie', 'rosie',
    'lola', 'stella', 'ruby', 'coco', 'coco', 'penny', 'sophie', 'willow', 'hazel',
    'nina', 'maya', 'zoe', 'ellie', 'pippa', 'poppy', 'lily', 'ivy', 'ginger',
    'pepper', 'honey', 'sugar', 'cookie', 'toffee', 'mocha', 'latte', 'muffin',
    'princess', 'queen', 'lady', 'girl', 'she', 'her',
    'adagio', 'aria', 'symphony', 'melody', 'harmony', 'sonata', 'vivace',
    '娜娜', '妞妞', '豆豆', '妹妹', '花花', '公主', '糖糖', '布丁', '奶茶', '团子',
    '圆圆', '安安', '可可', '露露', '咪咪', '贝贝', '姐姐', '妹妹', '囡囡'
  ]);
  // 常见的公狗名
  const MALE = new Set([
    'max', 'buddy', 'charlie', 'rocky', 'leo', 'duke', 'jack', 'toby', 'oliver',
    'oscar', 'teddy', 'milo', 'cooper', 'bear', 'tucker', 'winston', 'louie',
    'bruno', 'jax', 'zeus', 'apollo', 'atlas', 'thor', 'loki', 'rex', 'ace',
    'bandit', 'buster', 'chester', 'diesel', 'gizmo', 'harley', 'jackson',
    'king', 'kobe', 'mickey', 'peanut', 'pepper', 'puppy', 'rocco', 'ranger',
    'sam', 'sammy', 'shadow', 'simba', 'sparky', 'tank', 'tyson', 'walter',
    '旺财', '大黄', '小白', '黑豆', '虎子', '球球', '皮皮', '多多', '壮壮',
    '弟弟', '哥哥', '老板', '将军', '土豆'
  ]);

  function guessSex(name) {
    if (!name) return 'other';
    const raw = String(name).trim().toLowerCase();
    if (!raw) return 'other';
    // 先整名匹配
    if (FEMALE.has(raw)) return 'female';
    if (MALE.has(raw)) return 'male';
    // 中文名里带「妹」「妞」「妈」等
    if (/[妞妹母女娃娘妃公主]$/.test(raw)) return 'female';
    if (/[哥弟爷爸王虎仔]$/.test(raw)) return 'male';
    // 英文名以 a / ie / y 结尾偏女性，o / er / y 之外偏男性（弱规则，只在前两条不中时用）
    if (/[a]$/.test(raw) && raw.length > 3) return 'female';
    if (/[o]$/.test(raw) && raw.length > 3) return 'male';
    return 'other';
  }

  const MARK = `<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg"><g opacity=".97"><ellipse cx="34" cy="56" rx="9" ry="13" fill="currentColor" transform="rotate(-14 34 56)"/><circle cx="29" cy="36" r="3.1" fill="currentColor"/><circle cx="35.5" cy="33.5" r="3.4" fill="currentColor"/><circle cx="42" cy="33.5" r="3.2" fill="currentColor"/><circle cx="47.5" cy="36.5" r="2.6" fill="currentColor"/></g><g opacity=".62"><ellipse cx="63" cy="40" rx="8" ry="11.5" fill="currentColor" transform="rotate(10 63 40)"/><circle cx="58" cy="23" r="2.7" fill="currentColor"/><circle cx="63.5" cy="20.5" r="3" fill="currentColor"/><circle cx="69" cy="21" r="2.8" fill="currentColor"/><circle cx="73.5" cy="24" r="2.3" fill="currentColor"/></g></svg>`;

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
        <div class="ob-art"><img src="art/hero.png" alt="" style="object-position:70% center"></div>
        <div class="ob-body">
          <div class="ob-logo"><span class="ob-mark">${MARK}</span><b>Slow Walker</b></div>
          <h1 class="ob-title">走得慢一点，<br><em>才能听见自己</em>。</h1>
          <p class="ob-sub">这半小时不是任务，是你留给自己的。走多慢都行，走完记一句给今天的自己。</p>
          <div class="ob-facts">
            <span>天气 · 路面温度</span>
            <span>30–60 分钟路线</span>
            <span>GPS 记录 · 足迹</span>
          </div>
          <button class="ob-cta" data-ob-next>开始设置</button>
          <button class="ob-skip" data-ob-skip>跳过，以后再说</button>
        </div>
      </div>`;
    $('[data-ob-next]', obRoot()).onclick = renderHome;
    $('[data-ob-skip]', obRoot()).onclick = close;
  }

  /* ---------- 2. 家在哪 ---------- */
  function renderHome() {
    const savedLabel = (() => { try { return localStorage.getItem('walk:home') || ''; } catch { return ''; } })();

    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 1 / 2</p>
          <h2 class="ob-title">你家在哪一带？</h2>
          <p class="ob-sub">用来算路线离你多远、天气按哪个区报。不会公开，也不会一直追踪你。</p>

          <div class="ob-home-box" id="ob-home-box">
            <div class="ob-home-state" id="ob-home-state">
              <span class="ob-home-dot"></span>
              <span>正在定位…</span>
            </div>
          </div>

          <button class="ob-cta" data-ob-next disabled>下一步</button>
          <button class="ob-skip" data-ob-skip>先跳过，用默认位置</button>
        </div>
      </div>`;

    const stateEl = document.getElementById('ob-home-state');
    const nextBtn = $('[data-ob-next]', obRoot());
    let home = null;

    if (savedLabel) {
      stateEl.innerHTML = `<span class="ob-home-dot ok"></span><span>${escapeHTML(savedLabel)}</span>`;
      nextBtn.disabled = false;
      home = { label: savedLabel };
    }

    const apply = (label, lat, lng) => {
      home = { label, lat, lng };
      stateEl.innerHTML = `<span class="ob-home-dot ok"></span><span>${escapeHTML(label)}</span>`;
      nextBtn.disabled = false;
    };

    const fail = (msg) => {
      stateEl.innerHTML = `<span class="ob-home-dot warn"></span><span>${escapeHTML(msg)}</span>`;
      nextBtn.disabled = false;
      home = { label: 'Jalan Mutiara（默认）' };
    };

    // 自动定位
    if (!navigator.geolocation) {
      fail('这个浏览器不支持定位，用默认位置 Jalan Mutiara');
    } else {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          // 尝试反查地名；失败就用坐标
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
          apply(label, lat, lng);
        },
        () => {
          fail('没拿到位置，用默认位置 Jalan Mutiara');
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
      );
    }

    nextBtn.onclick = () => {
      if (!home) return;
      saveLocal({ home_label: home.label, home_lat: home.lat, home_lng: home.lng });
      renderName();
    };
    $('[data-ob-skip]', obRoot()).onclick = () => {
      saveLocal({ home_label: 'Jalan Mutiara（默认）' });
      renderName();
    };
  }

  /* ---------- 3. 叫什么（自动判断代词） ---------- */
  function renderName() {
    const saved = (() => { try { return localStorage.getItem('walk:dog_name') || ''; } catch { return ''; } })();
    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 2 / 2</p>
          <h2 class="ob-title">她叫什么？</h2>
          <p class="ob-sub">填名字就好，我们会自动用「她 / 他 / 它」来称呼。猜错了下面可以改。</p>
          <label class="field" style="margin-top:8px">
            <span>名字</span>
            <input id="ob-name" type="text" value="${escapeHTML(saved)}" placeholder="例如 Adagio" autofocus>
          </label>
          <div class="ob-sex-hint" id="ob-sex-hint"></div>
          <button class="ob-cta" data-ob-next>继续</button>
        </div>
      </div>`;

    const input = document.getElementById('ob-name');
    const hint = document.getElementById('ob-sex-hint');
    let chosen = null;   // 用户手动改过就用这个

    const pronounOf = (sex) => sex === 'female' ? '她' : sex === 'male' ? '他' : '它';

    const updateHint = () => {
      const name = (input.value || '').trim();
      const sex = chosen || guessSex(name);
      const p = pronounOf(sex);
      const label = sex === 'female' ? '女孩' : sex === 'male' ? '男孩' : '不分性别';
      hint.innerHTML = `
        <span class="ob-sex-now">用「${p}」称呼${name ? ' · ' + label : ''}</span>
        <span class="ob-sex-alt">
          ${sex !== 'female' ? '<button type="button" data-pick="female">改成她</button>' : ''}
          ${sex !== 'male' ? '<button type="button" data-pick="male">改成他</button>' : ''}
          ${sex !== 'other' ? '<button type="button" data-pick="other">用「它」</button>' : ''}
        </span>`;
      $$('[data-pick]', hint).forEach(b => {
        b.onclick = () => { chosen = b.dataset.pick; updateHint(); };
      });
    };

    if (input) {
      input.addEventListener('input', () => { chosen = null; updateHint(); });
      setTimeout(() => { input.focus(); }, 50);
    }
    updateHint();

    $('[data-ob-next]', obRoot()).onclick = () => {
      const name = (input && input.value.trim()) || saved || 'Adagio';
      const sex = chosen || guessSex(name);
      saveLocal({ dog_name: name, dog_sex: sex });
      renderDone(name, sex);
    };
  }

  /* ---------- 4. 完成 ---------- */
  function renderDone(name, sex) {
    const pronoun = sex === 'female' ? '她' : sex === 'male' ? '他' : '它';
    obRoot().innerHTML = `
      <div class="ob-step ob-done">
        <div class="ob-done-art"><img src="art/seated.png" alt="" style="object-position:center 25%"></div>
        <div class="ob-body">
          <div class="ob-mark" style="width:64px;height:64px;background:#FFFDFA">${MARK}</div>
          <h2 class="ob-title">好了，<br>带 ${escapeHTML(name)} 去散步吧。</h2>
          <p class="ob-sub">走得慢不是效率低 —— 是你把这段时间，留给了自己和${pronoun}。</p>
          <button class="ob-cta" data-ob-finish>进入 Slow Walker</button>
        </div>
      </div>`;
    $('[data-ob-finish]', obRoot()).onclick = () => {
      setDone();
      close();
      if (typeof render === 'function') render();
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

  // 暴露给外部复用
  window.guessDogSex = guessSex;
})();
