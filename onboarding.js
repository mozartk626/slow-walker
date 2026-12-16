// Preferences influence ranking. Explicit Explore filters always take precedence.
const PREFERENCES = [
  ['green', '树荫和自然', r => r.shadePct >= 75 || r.mood.includes('green')],
  ['sit', '途中坐一坐', r => r.mood.includes('sit')],
  ['run', '去狗狗跑场', r => r.offleash],
  ['clear', '安静的小路', r => r.mood.includes('clear')],
  ['sniff', '慢慢闻一闻', r => r.loop && r.transit === 'none'],
  ['short', '半小时以内', r => r.walkMin <= 30]
];

function startOnboarding(edit = false) {
  if (document.querySelector('#onboarding') || (!edit && store.get('onboard', false))) return;
  const el = document.createElement('dialog');
  el.id = 'onboarding';
  el.className = 'onboarding';
  document.body.appendChild(el);
  el.showModal();
  let name = journal.profile?.dog_name || localDogName();
  const prefs = new Set(state.preferences);
  const owner = walkOwner();
  function finish(save) {
    if (owner !== walkOwner()) { el.remove(); return; }
    if (save) {
      state.preferences = [...prefs];
      store.set('preferences', state.preferences);
      if (!edit && name && !journal.profile?.dog_name) {
        try { walkStorage.setItem('walk:dog_name', name); } catch {}
      }
    }
    store.set('onboard', true);
    state.picked = null;
    if (!edit) state.tab = 'today';
    el.close();
    el.remove();
    render();
    window.scrollTo(0, 0);
    if (save && !edit && !HOME.configured) openHomePicker();
  }
  function step(n) {
    el.scrollTop = 0;
    el.innerHTML = n === 0 ? `
      <div class="ob-step ob-welcome">
        <div class="ob-art"><img src="art/welcome.webp" alt="Adagio 和树荫下的小黄蝶"></div>
        <div class="ob-body">
          <div class="ob-logo"><img class="brand-mark" src="icon.svg?v=adagio" width="32" height="32" alt="">Slow <i>Walker</i></div>
          <h1 class="ob-title">今天，跟着鼻子走。</h1>
          <p class="ob-sub">我是 Adagio。和狗狗一起挑条新加坡的小路，沿途拍张照，回来写一句散步日记。</p>
          <button class="ob-cta" data-ob-next>认识一下吧</button>
          <button class="ob-skip" data-ob-skip>直接看路线</button>
        </div>
      </div>` : `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <div class="ob-tools">
            <button data-ob-back>${edit ? '取消' : '‹ 返回'}</button>
            <span>${edit ? '散步偏好' : n + (HOME.configured ? ' / 2' : ' / 3')}</span>
            ${edit ? '<span></span>' : '<button data-ob-skip>跳过设置</button>'}
          </div>
          <img class="ob-dog" src="art/${n === 1 ? 'hello' : 'leash'}.webp" alt="">
          ${n === 1 ? `
            <h1 class="ob-title">你的狗狗叫什么？</h1>
            <p class="ob-sub">以后每次出门，我都会叫上它。</p>
            <input class="dog-input" id="ob-name" aria-label="狗狗的名字，选填" maxlength="36" value="${escapeHTML(name)}" placeholder="狗狗的名字（选填）" autocomplete="off">
          ` : `
            <h1 class="ob-title">${name ? escapeHTML(name) + ' ' : '你们'}喜欢怎么散步？</h1>
            <p class="ob-sub">可以多选。我会把适合你们的路线排在前面。</p>
            <div class="preferences">${PREFERENCES.map(([k,label]) => `
              <button data-pref="${k}" aria-pressed="${prefs.has(k)}">${label}</button>`).join('')}</div>
          `}
          <button class="ob-cta" data-ob-next>${n === 1 ? '下一步' : edit ? '保存偏好' : HOME.configured ? '看看今天的推荐' : '下一步 · 选出发地'}</button>
          <p class="ob-caption">偏好保存在这台设备上，可在「我们」修改。</p>
        </div>
      </div>`;
    const input = el.querySelector('input');
    if (input) {
      input.oninput = () => { name = input.value.trim(); };
      input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) step(2); };
    }
    el.querySelectorAll('[data-pref]').forEach(b => b.onclick = () => {
      const k = b.dataset.pref;
      prefs.has(k) ? prefs.delete(k) : prefs.add(k);
      b.setAttribute('aria-pressed', String(prefs.has(k)));
    });
    const back = el.querySelector('[data-ob-back]');
    if (back) back.onclick = () => edit ? finish(false) : step(n - 1);
    const skip = el.querySelector('[data-ob-skip]');
    if (skip) skip.onclick = () => finish(false);
    el.querySelector('[data-ob-next]').onclick = () => n === 2 ? finish(true) : step(n + 1);
    el.oncancel = e => { e.preventDefault(); if (n && !edit) step(n - 1); else finish(false); };
  }
  step(edit ? 2 : 0);
}
function resetOnboarding() { store.set('onboard', false); startOnboarding(); }
