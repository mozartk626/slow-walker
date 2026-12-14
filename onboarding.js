/* Slow Walker · onboarding
   首次打开或 localStorage walk:onboard !== 'done' 时弹出。
   不依赖登录：资料先存本地，登录后随 profile 同步。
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
    } catch {}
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

  function renderWelcome() {
    obRoot().innerHTML = `
      <div class="ob-step ob-welcome">
        <div class="ob-art"><img src="art/hero.png" alt="" style="object-position:70% center"></div>
        <div class="ob-body">
          <div class="ob-logo"><span class="ob-mark">${MARK}</span><b>Slow Walker</b></div>
          <h1 class="ob-title">走得慢一点，<br><em>才能听见自己</em>。</h1>
          <p class="ob-sub">这半小时不是任务，是你留给自己的。她走多慢，你就走多慢。走完记一句给今天的自己。</p>
          <div class="ob-facts">
            <span>天气 · 路面温度</span>
            <span>30–60 分钟路线</span>
            <span>GPS 记录 · 足迹</span>
          </div>
          <button class="ob-cta" data-ob-next>开始设置</button>
          <button class="ob-skip" data-ob-skip>跳过，以后再说</button>
        </div>
      </div>`;
    $('[data-ob-next]', obRoot()).onclick = renderName;
    $('[data-ob-skip]', obRoot()).onclick = close;
  }

  function renderName() {
    const saved = localStorage.getItem('walk:dog_name') || '';
    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 1 / 3</p>
          <h2 class="ob-title">它叫什么？</h2>
          <p class="ob-sub">我们会用这个名字称呼${saved ? saved : '她'}。</p>
          <label class="field" style="margin-top:8px">
            <span>名字</span>
            <input id="ob-name" type="text" value="${escapeHTML(saved)}" placeholder="例如 Adagio" autofocus>
          </label>
          <button class="ob-cta" data-ob-next>继续</button>
        </div>
      </div>`;
    const input = document.getElementById('ob-name');
    if (input) setTimeout(() => input.focus(), 50);
    $('[data-ob-next]', obRoot()).onclick = () => {
      const name = (input && input.value.trim()) || saved || 'Adagio';
      saveLocal({ dog_name: name });
      renderSex(name);
    };
  }

  function renderSex(name) {
    obRoot().innerHTML = `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <p class="ob-step-label">Step 2 / 3</p>
          <h2 class="ob-title">${escapeHTML(name)} 是女孩还是男孩？</h2>
          <p class="ob-sub">这决定 App 里用「她 / 他 / 它」来称呼。</p>
          <div class="ob-cards">
            <button class="ob-card" data-sex="female">
              <span class="ob-card-img"><img src="art/hero.png" alt="" style="object-position:20% center"></span>
              <b>女孩</b><span>用「她」</span>
            </button>
            <button class="ob-card" data-sex="male">
              <span class="ob-card-img"><img src="art/path.png" alt="" style="object-position:60% center"></span>
              <b>男孩</b><span>用「他」</span>
            </button>
            <button class="ob-card" data-sex="other">
              <span class="ob-card-img"><img src="art/seated.png" alt="" style="object-position:center 30%"></span>
              <b>不想分</b><span>用「它」</span>
            </button>
          </div>
        </div>
      </div>`;
    $$('[data-sex]', obRoot()).forEach(btn => {
      btn.onclick = () => {
        saveLocal({ dog_sex: btn.dataset.sex });
        renderDone(name, btn.dataset.sex);
      };
    });
  }

  function renderDone(name, sex) {
    const pronoun = sex === 'female' ? '她' : sex === 'male' ? '他' : '它';
    obRoot().innerHTML = `
      <div class="ob-step ob-done">
        <div class="ob-done-art"><img src="art/seated.png" alt="" style="object-position:center 25%"></div>
        <div class="ob-body">
          <div class="ob-mark" style="width:64px;height:64px;background:#FFFDFA">${MARK}</div>
          <h2 class="ob-title">好了，<br>带 ${escapeHTML(name)} 去散步吧。</h2>
          <p class="ob-sub">记住：走得慢不是效率低，是你 deliberately 把这段时间留给了自己和${pronoun}。</p>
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
})();
