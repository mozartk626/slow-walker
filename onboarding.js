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
  }
  el.setAttribute('aria-labelledby','ob-title');
  function draw() {
    el.innerHTML = edit ? `
      <div class="ob-step ob-form">
        <div class="ob-body">
          <div class="ob-tools"><button data-ob-back>${uiText('取消')}</button><span>${uiText('散步偏好')}</span><span></span></div>
          <img class="ob-dog" src="art/leash.webp" alt="">
          <h1 class="ob-title" id="ob-title">${english() ? 'How do you like to walk?' : `${name ? escapeHTML(name) + ' ' : '你们'}喜欢怎么散步？`}</h1>
          <p class="ob-sub">${uiText('可以多选。适合你们的路线会排在前面。')}</p>
          <div class="preferences">${PREFERENCES.map(([k,label]) => `
            <button data-pref="${k}" aria-pressed="${prefs.has(k)}">${uiText(label)}</button>`).join('')}</div>
          <button class="ob-cta" data-ob-next>${uiText('保存偏好')}</button>
          <p class="ob-caption">${uiText('偏好保存在这台设备上。')}</p>
        </div>
      </div>` : `
      <div class="ob-step ob-welcome">
        <div class="ob-art"><img src="art/welcome.webp" alt="${uiText('Adagio 和树荫下的小黄蝶')}"></div>
        <form class="ob-body">
          <div class="welcome-heading">
            <div class="ob-logo"><img class="brand-mark" src="icon.svg?v=walk1" width="32" height="32" alt="">Slow <i>Walk</i></div>
            <button type="button" data-ob-language>${english()?'简体中文':'English'}</button>
          </div>
          <h1 class="ob-title" id="ob-title"><label for="ob-name">${uiText('你的狗狗叫什么？')}</label></h1>
          <input class="dog-input" id="ob-name" maxlength="36" value="${escapeHTML(name)}" placeholder="${uiText('狗狗的名字（选填）')}" autocomplete="off" enterkeyhint="done">
          <button type="submit" class="ob-cta" data-ob-next>${uiText('一起去走走')}</button>
          <button type="button" class="ob-skip" data-ob-skip>${uiText('先跳过')}</button>
        </form>
      </div>`;
    if (edit) {
      el.querySelectorAll('[data-pref]').forEach(b => b.onclick = () => {
        const k = b.dataset.pref;
        prefs.has(k) ? prefs.delete(k) : prefs.add(k);
        b.setAttribute('aria-pressed', String(prefs.has(k)));
      });
      el.querySelector('[data-ob-back]').onclick = () => finish(false);
      el.querySelector('[data-ob-next]').onclick = () => finish(true);
    } else {
      el.querySelector('[data-ob-language]').onclick = () => {
        name = el.querySelector('#ob-name').value;
        setLanguage(english()?'zh':'en');
        draw();
        el.querySelector('[data-ob-language]').focus();
      };
      el.querySelector('form').onsubmit = e => {
        e.preventDefault();
        name = el.querySelector('#ob-name').value.trim();
        finish(true);
      };
      el.querySelector('[data-ob-skip]').onclick = () => finish(false);
    }
  }
  draw();
  el.oncancel = e => { e.preventDefault(); finish(false); };
  el.showModal();
}
function resetOnboarding() { store.set('onboard', false); startOnboarding(); }
