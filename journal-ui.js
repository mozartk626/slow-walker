/* =========================================================
   journal-ui.js — 打卡 / 个人页 / 地点标记 的界面
   ========================================================= */

/* ---------------- 打卡面板 ---------------- */
function openLogWalk(routeId) {
  const r = routeById(routeId);
  if (!r) return;
  if (!account.user) { openAuth(); return; }

  const sheet = $('#sheet');
  const moods = (typeof MOODS !== 'undefined' ? MOODS : []);

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="${uiText('返回')}">${icon('back')}</button>
      <p class="sheet-title">${uiText('记一笔')}</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:6px">
      <h2>${escapeHTML(r.mine?r.title:uiText(r.title))}</h2>
      <p>${fmtDate(todayISO())} · ${r.distanceKm} km</p>
    </div>

    <div class="section">
      <h3>${uiText('走了多久')}</h3>
      <div class="chip-row" data-minutes-row>
        ${[20, 30, 45, 60, 90].map(m =>
          `<button class="chip ${m === r.walkMin ? 'on' : ''}" data-min="${m}">${m} ${uiText('分钟')}</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <h3>${uiText('这趟是什么感觉')}</h3>
      <div class="chip-row" data-mood-row>
        ${moods.map(m =>
          `<button class="chip" data-logmood="${m.id}">${uiText(m.label)}</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <h3>${uiText('随手记')}</h3>
      <textarea class="note-input" data-note rows="3"
        placeholder="${english()?'What caught your dog’s attention today?':`今天${(journal.profile && journal.profile.dog_sex === 'female') ? '她' : (journal.profile && journal.profile.dog_sex === 'male') ? '他' : localDogPronoun()}看到什么了？哪里特别好玩？`}"></textarea>
    </div>

    <p class="auth-err" id="log-err" role="alert"></p>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn primary full" data-save-walk>${uiText('存下来')}</button>
    </div>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  let minutes = r.walkMin;
  let mood = state.mood || null;

  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);

  $$('[data-min]', sheet).forEach(b => b.onclick = () => {
    minutes = Number(b.dataset.min);
    $$('[data-min]', sheet).forEach(x => x.classList.toggle('on', x === b));
  });

  $$('[data-logmood]', sheet).forEach(b => b.onclick = () => {
    mood = mood === b.dataset.logmood ? null : b.dataset.logmood;
    $$('[data-logmood]', sheet).forEach(x => x.classList.toggle('on', x.dataset.logmood === mood));
  });
  if (mood) {
    const on = $(`[data-logmood="${mood}"]`, sheet);
    if (on) on.classList.add('on');
  }

  const save = $('[data-save-walk]', sheet);
  save.onclick = async () => {
    const err = $('#log-err', sheet);
    err.textContent = '';
    save.disabled = true;
    save.textContent = uiText('保存中…');
    try {
      const note = $('[data-note]', sheet).value.trim();
      const wx = state.weather
        ? [state.weather.forecast, state.weather.airC != null ? Math.round(state.weather.airC)+'°C' : ''].filter(Boolean).join(' · ') || null
        : null;
      await addWalk({ routeId: r.id, minutes, mood, note, weather: wx });
      if (!state.visited.has(r.id)) await toggleVisited(r.id);
      closeSheet();
      render();
    } catch (e) {
      err.textContent = uiText(String((e && e.message) || e));
      save.disabled = false;
      save.textContent = uiText('存下来');
    }
  };
}

/* ---------------- 打卡记录卡片 ---------------- */
function walkCardHTML(w) {
  const pronoun = (journal.profile && journal.profile.dog_sex === 'female') ? '她' : (journal.profile && journal.profile.dog_sex === 'male') ? '他' : localDogPronoun();
  const r = routeById(w.route_id);
  const title = r ? (r.mine?r.title:uiText(r.title)) : (w.route_id || (english()?'A walk together':'和' + pronoun + '出门走走'));
  const m = moodLabel(w.mood);
  return `
    <article class="walk-card">
      <div class="walk-top">
        <span class="walk-date">${fmtDate(w.walked_on)}</span>
        ${w.minutes ? `<span class="walk-min">${w.minutes} ${uiText('分钟')}</span>` : ''}
        ${m ? `<span class="walk-mood">${uiText(m)}</span>` : ''}
      </div>
      <p class="walk-title">${escapeHTML(title)}</p>
      ${w.note ? `<p class="walk-note">${escapeHTML(w.note)}</p>` : ''}
      ${w.weather ? `<p class="walk-wx">${escapeHTML(w.weather)}</p>` : ''}
      <button class="walk-del" data-del-walk="${w.id}" aria-label="${uiText('删除')}">${uiText('删除')}</button>
    </article>`;
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* 把各种来源的日期统一成 <input type="date"> 能认的 YYYY-MM-DD */
function toDateInput(v) {
  if (!v) return '';
  if (typeof v === 'string') {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const d = new Date(v);
    if (!isNaN(d.getTime())) return isoDate(d);
    return '';
  }
  if (v instanceof Date && !isNaN(v.getTime())) return isoDate(v);
  return '';
}

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* 由生日算出「3 岁 5 个月」这样的显示文字 */
function ageLabel(v) {
  const iso = toDateInput(v);
  if (!iso) return uiText('填了生日，这里会算出年龄');
  const b = new Date(iso + 'T00:00:00');
  if (isNaN(b.getTime())) return '';
  const now = new Date();
  if (b > now) return uiText('生日还没到呢');
  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months -= 1;
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (english()) return [y && y+' yr', (m || !y) && m+' mo'].filter(Boolean).join(' ');
  if (y <= 0) return `${m} 个月大`;
  return m ? `${y} 岁 ${m} 个月` : `${y} 岁`;
}

function bindHomeEditor() {
  const button = $('[data-edit-home]');
  if (button) button.onclick = openHomePicker;
}

function openHomePicker() {
  if ($('#home-picker')) return;
  const owner = walkOwner();
  const dialog = document.createElement('dialog');
  dialog.id = 'home-picker';
  dialog.setAttribute('aria-labelledby','home-title');
  dialog.innerHTML = `
    <div class="ob-tools"><b>${uiText('常用出发地')}</b><button data-dismiss autofocus>${HOME.configured ? uiText('取消') : uiText('暂时跳过')}</button></div>
    <h2 id="home-title">${uiText('你们平时从哪里出发？')}</h2>
    <p>${english()?'Use a Singapore postal code or search for a city or neighbourhood worldwide.':'新加坡可输入六位邮编，其他地区可搜索城市或街区。'}</p>
    <div class="home-modes">
      <button data-mode="postal" aria-pressed="true">${uiText('邮编')}</button>
      <button data-mode="area" aria-pressed="false">${uiText('街区 / 地铁站')}</button>
    </div>
    <form class="ob-home-search">
      <input type="search" autocomplete="off" required>
      <button type="submit">${uiText('查找')}</button>
    </form>
    <p class="ob-home-tip" data-hint></p>
    <div class="ob-home-results" aria-live="polite"></div>
    <button data-home-gps>${uiText('◎ 使用当前位置')}</button>
    <p class="ob-home-tip">${uiText('确认后，出发地坐标和区域名保存在这台设备上。首页只显示区域名。')}</p>
    <small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small>
    <p class="ob-home-tip postal-credit">${uiText('邮编来自')} <a href="https://github.com/faezlatiff/SingaporePostalToLatLong" target="_blank" rel="noopener">${uiText('OneMap 公开快照（2023 年 7 月）')}</a> · <a href="https://data.gov.sg/open-data-licence" target="_blank" rel="noopener">${uiText('开放数据许可')}</a></p>
    ${HOME.configured ? `<button data-remove-home>${uiText('清除常用出发地')}</button>` : ''}`;
  document.body.appendChild(dialog);
  const input = $('input',dialog);
  const results = $('.ob-home-results',dialog);
  const valid = () => dialog.open && owner === walkOwner();
  dialog.onclose = () => dialog.remove();
  $('[data-dismiss]',dialog).onclick = () => dialog.close();
  function choose(place) {
    if (!valid()) return;
    try {
      for (const [i,key] of ['walk:home','walk:home_lat','walk:home_lng'].entries()) {
        if (place) walkStorage.setItem(key, String(place[i]));
        else walkStorage.removeItem(key);
      }
    } catch {
      results.textContent = uiText('浏览器无法保存设置，请检查存储权限。');
      return;
    }
    dialog.close();
    dialog.remove();
    applyHome();
    Object.assign(state, {picked:null, range:'all', homeMode:false, homeWeather:null, weather:null, wxState:'loading'});
    render();
    loadWeather();
  }
  const remove = $('[data-remove-home]',dialog);
  if (remove) remove.onclick = () => choose(null);
  function display(list) {
    results.innerHTML = list.map(([name],i) =>
      `<button class="ob-home-result" data-area="${i}">${escapeHTML(name)}</button>`).join('') ||
      `<p class="ob-home-tip">${uiText('没有匹配的区域。试试搜索附近的地铁站。')}</p>`;
    $$('[data-area]',results).forEach(b => b.onclick = () => choose(list[Number(b.dataset.area)]));
  }
  let request = 0;
  let postal = true;
  const hint = $('[data-hint]',dialog);
  function switchMode(next) {
    request++;
    postal = next;
    $$('[data-mode]',dialog).forEach(b => b.setAttribute('aria-pressed',String((b.dataset.mode === 'postal') === postal)));
    input.value = '';
    input.inputMode = postal ? 'numeric' : 'search';
    input.maxLength = 90;
    input.placeholder = postal ? uiText('例如 200640') : uiText('如 Punggol 或 Orchard MRT');
    input.setAttribute('aria-label',postal ? uiText('新加坡六位邮编') : uiText('街区或地铁站'));
    hint.textContent = postal ? uiText('在本机匹配邮编，不上传邮编。') : uiText('可直接选区。点击查找会将地名发给 OpenStreetMap。');
    if (postal) results.replaceChildren();
    else display(HOME_AREAS);
    results.scrollTop = 0;
  }
  $$('[data-mode]',dialog).forEach(b => b.onclick = () => switchMode(b.dataset.mode === 'postal'));
  function confirmPoint(lat,lng,detail) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
      results.textContent = uiText('无法定位');
      return;
    }
    const label = singapore({lat,lng}) ? nearestArea(lat,lng) : (english()?'Home area':'常用出发地');
    results.innerHTML = `<div class="home-match"><strong>${escapeHTML(detail)}</strong>
      <small>${english()?'Home area':'常用出发地区域'} · ${escapeHTML(label)}</small>
      <button data-confirm-home>${uiText('设为常用出发地')}</button></div>`;
    $('[data-confirm-home]',results).onclick = () => choose([label, lat, lng]);
  }
  $('[data-home-gps]',dialog).onclick = () => {
    const current = ++request;
    const failure = () => {
      if (valid() && current === request) results.textContent = uiText('无法定位，请检查定位权限或改用邮编和街区。');
    };
    if (!navigator.geolocation) return failure();
    results.textContent = uiText('正在定位…');
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!valid() || current !== request) return;
      const accuracy = coords.accuracy ? english()?` · ±${Math.ceil(coords.accuracy)} m`:` · 精度约 ${Math.ceil(coords.accuracy)} 米` : '';
      confirmPoint(coords.latitude,coords.longitude,uiText('当前位置')+accuracy);
    },failure,{enableHighAccuracy:true,timeout:10000,maximumAge:0});
  };
  input.oninput = () => {
    request++;
    if (postal) results.replaceChildren();
    else display(HOME_AREAS.filter(([name]) => name.toLowerCase().includes(input.value.trim().toLowerCase())));
    results.scrollTop = 0;
  };
  $('form',dialog).onsubmit = async e => {
    e.preventDefault();
    const query = input.value.trim().normalize('NFKC');
    const current = ++request;
    if (postal) {
      if (!/^\d{6}$/.test(query)) {
        results.textContent = uiText('请输入完整的六位数字，包括开头的 0。');
        return;
      }
      results.textContent = uiText('正在匹配邮编…');
      try {
        const point = await lookupPostal(query);
        if (!valid() || current !== request) return;
        if (!point) {
          results.textContent = uiText('没有收录这个邮编。请核对数字，或改用当前位置、街区。');
          return;
        }
        confirmPoint(point.lat,point.lng,point.road || uiText('新加坡 ') + query);
      } catch {
        if (valid() && current === request) results.textContent = uiText('邮编表加载失败，请重试或选择街区。');
      }
      return;
    }
    if (/\d{6}/.test(query) || /^[\d\s-]+$/.test(query)) {
      switchMode(true);
      input.value = query;
      results.textContent = uiText('请在邮编栏输入六位数字，再点查找。');
      return;
    }
    if (query.length < 2) return input.oninput();
    const exact = HOME_AREAS.filter(([name]) => name.toLowerCase() === query.toLowerCase());
    if (exact.length) return display(exact);
    results.textContent = uiText('正在查找…');
    try {
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=6&q=' + encodeURIComponent(query));
      const rows = await res.json();
      if (!valid() || current !== request) return;
      display(rows.map(r => [r.display_name.split(',').slice(0,2).join(' · '), Number(r.lat), Number(r.lon)])
        .filter(([,lat,lng]) => Number.isFinite(lat) && Number.isFinite(lng)));
    } catch {
      if (valid() && current === request) results.textContent = uiText('搜索暂时不可用，清空输入即可从街区列表选择。');
    }
  };
  switchMode(true);
  dialog.showModal();
}

/* ---------------- 个人页 ---------------- */
function renderProfile() {
  const p = journal.profile || {};
  const st = walkStats();
  const signedIn = account.status === 'signed-in';
  const pronoun = p.dog_sex === 'female' ? '她' : p.dog_sex === 'male' ? '他' : localDogPronoun();

  const avatar = photoURL(p.dog_photo_path);
  const person = walkerName();
  const dog = p.dog_name || localDogName() || uiText('我的狗狗');
  const accountLabel = signedIn ? uiText('账号与同步') : account.status === 'pending' ? uiText('确认邮箱') : uiText('登录');

  return `
  <div class="walk-intro profile-head">
    <h1>${uiText('我的')}</h1>
    <button data-account>${accountLabel} ›</button>
  </div>
  <div class="section">
    <div class="dog-card">
      <button class="dog-photo" data-dog-photo aria-label="${uiText('更换狗狗照片')}">
        ${avatar ? `<img src="${avatar}" alt="${english()?'Dog photo':pronoun+'的照片'}" style="object-position:center 25%">` : `
          <div class="photo-empty">
            ${icon('paw')}
            <span>${signedIn ? uiText('添加照片') : uiText('登录加照片')}</span>
          </div>`}
      </button>
      <div class="dog-meta">
        <p class="dog-name">${escapeHTML(person || uiText('我'))} <i>&amp;</i> ${escapeHTML(dog)}</p>
        ${p.dog_breed ? `<p class="dog-sub">${escapeHTML(p.dog_breed)}</p>` : ''}
        ${p.bio ? `<p class="dog-bio">${escapeHTML(p.bio)}</p>` : ''}
      </div>
    </div>
    <input type="file" accept="image/*" data-dog-file hidden>
  </div>

  <div class="journal-actions">
    <button data-preferences>${uiText('散步偏好')}</button>
    <button data-settings>${uiText('资料与出发地')}</button>
  </div>
  <button class="display-settings" data-scenes aria-haspopup="dialog">
    <img src="${homeScene()[3]}" alt=""><span><strong>${uiText('显示设置')}</strong><small>${uiText(homeScene()[1])} · ${english()?'English':'简体中文'}</small></span> ›
  </button>
  ${sceneKeepsakes().length ? `<details class="keepsakes">
    <summary>${english()?'Saved scenes':'收藏的风景'} · ${sceneKeepsakes().length}</summary>
    <small>${english()?'On this device':'仅保存在本机'}</small>
    ${sceneKeepsakes().map(({src,entry},i)=>{
      const photo=scenePhotos.find(p=>p.src===src);
      return `<article><img loading="lazy" src="${escapeHTML(src)}" alt="">
        <div>${entry ? verseHTML(entry) : ''}
        ${photo?`<small>${english()?photo.en:photo.zh} · © ${photo.author}</small>`:''}</div>
        <button data-forget-scene="${i}" aria-label="${english()?'Remove from saved':'取消收藏'}">×</button></article>`;
    }).join('')}</details>` : ''}
  ${st.count ? `<div class="walk-stats">
    <span><strong>${st.count}</strong>${uiText('次散步')}</span>
    <span><strong>${st.totalMin}</strong>${uiText('分钟')}</span>
    <span><strong>${st.dayCount}</strong>${uiText('天同行')}</span>
  </div>` : ''}
  ${renderJournal()}
  <details class="settings" id="settings">
    <summary>${uiText('资料与出发地')}</summary>
  <div class="section">
    <label class="field">
      <span>${uiText('我的昵称（选填）')}</span>
      <input id="p-display-name" maxlength="36" autocomplete="nickname" value="${escapeHTML(person)}" placeholder="${uiText('怎么称呼你？')}">
    </label>
    <h3>${uiText('狗狗资料')}</h3>
    <div class="form-grid">
      <label class="field">
        <span>${uiText('狗狗的名字')}</span>
        <input maxlength="36" id="p-dog-name" type="text" value="${escapeHTML(p.dog_name || walkStorage.getItem('walk:dog_name') || '')}" placeholder="${uiText('它叫什么')}">
      </label>
      <label class="field">
        <span>${uiText('品种')}</span>
        <input id="p-dog-breed" type="text" value="${escapeHTML(p.dog_breed || walkStorage.getItem('walk:dog_breed') || '')}" placeholder="${uiText('例如 中型混种')}">
      </label>
      <label class="field">
        <span>${uiText('体重 (kg)')}</span>
        <input id="p-dog-weight" type="number" inputmode="numeric" value="${p.dog_weight || walkStorage.getItem('walk:dog_weight') || ''}" placeholder="${uiText('选填')}">
      </label>
      <label class="field">
        <span>${uiText('生日')}</span>
        <input id="p-dog-birth" type="date" value="${toDateInput(p.dog_birth || walkStorage.getItem('walk:dog_birth'))}">
        <small id="p-dog-age" style="display:block;margin-top:6px;font-size:12px;color:var(--ink-2)">${ageLabel(p.dog_birth || walkStorage.getItem('walk:dog_birth'))}</small>
      </label>
    </div>
    <div class="field">
      <span>${uiText('性别（影响 App 里的称呼）')}</span>
      <div class="chip-row" id="p-dog-sex-row">
        <button type="button" class="chip ${(p.dog_sex === 'female' || (!p.dog_sex && walkStorage.getItem('walk:dog_sex') === 'female')) ? 'on' : ''}" data-sex="female">${uiText('女孩（她）')}</button>
        <button type="button" class="chip ${(p.dog_sex === 'male' || (!p.dog_sex && walkStorage.getItem('walk:dog_sex') === 'male')) ? 'on' : ''}" data-sex="male">${uiText('男孩（他）')}</button>
        <button type="button" class="chip ${(p.dog_sex === 'other' || (!p.dog_sex && walkStorage.getItem('walk:dog_sex') !== 'female' && walkStorage.getItem('walk:dog_sex') !== 'male')) ? 'on' : ''}" data-sex="other">${uiText('它')}</button>
      </div>
    </div>
    <label class="field">
      <span>${uiText('一句介绍')}</span>
      <textarea id="p-bio" class="note-input" rows="2"
        placeholder="${uiText('它喜欢什么，怕什么')}">${escapeHTML(p.bio || walkStorage.getItem('walk:dog_bio') || '')}</textarea>
    </label>
    <p class="auth-err" id="prof-err" role="alert"></p>
    <button class="btn primary full" data-save-profile>${uiText('保存')}</button>
  </div>

  <div class="section">
    <h3>${uiText('常用出发地')}</h3>
    <p style="margin:0 0 10px;font-size:13px;color:var(--ink-2)">${uiText('可切换到家附近找路线。无法定位时，天气和路线也会用这个地址。')}</p>
    <div class="ob-home-box">
      <div class="ob-home-state">
        <span class="ob-home-dot ok"></span>
        <span id="p-home-label">${escapeHTML(walkStorage.getItem('walk:home') || uiText('尚未设置，正在浏览全岛路线'))}</span>
      </div>
      <div class="ob-home-actions">
        <button type="button" class="ob-home-change" data-edit-home>${uiText('改一下位置')}</button>
      </div>
    </div>
  </div>

  </details>
  ${signedIn ? '' : `
  <div class="section">
    <div class="note-box info">${icon('info')}<span>${uiText('访客记录、照片和偏好只保存在此浏览器。登录后使用独立空间，退出后可再看访客记录。')}</span></div>
  </div>`}
  `;
}

function bindProfile() {
  document.querySelectorAll('[data-forget-scene]').forEach(button=>button.onclick=()=>{
    const items=sceneKeepsakes();
    items.splice(Number(button.dataset.forgetScene),1);
    store.set('saved-scenes',items);
    render();
    const saved=document.querySelector('.keepsakes');
    if (saved) saved.open=true;
  });
  $('[data-scenes]').onclick = chooseScene;
  $('[data-settings]').onclick = () => {
    $('#settings').open = true;
    $('#settings').scrollIntoView({ block: 'start' });
  };
  const fileInput = $('[data-dog-file]');
  const photoBox = $('[data-dog-photo]');
  if (photoBox && fileInput) {
    photoBox.onclick = () => {
      if (!account.user) { openAuth(); return; }
      if (confirm(uiText('头像会上传到公开图片存储，持有链接的人可以查看。继续吗？'))) fileInput.click();
    };
    fileInput.onchange = async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      photoBox.innerHTML = `<div class="photo-empty"><span>${uiText('上传中…')}</span></div>`;
      try {
        const old = journal.profile && journal.profile.dog_photo_path;
        const path = await uploadPhoto(f, 'dog');
        await saveProfile({ dog_photo_path: path });
        if (old) await removePhoto(old);
        render();
      } catch (e) {
        photoBox.innerHTML = `<div class="photo-empty"><span>${uiText('失败，再试')}</span></div>`;
        console.warn(e);
      }
    };
  }

  const sexRow = $('#p-dog-sex-row');
  let selectedSex = (journal.profile && journal.profile.dog_sex) || walkStorage.getItem('walk:dog_sex') || 'other';
  if (sexRow) {
    $$('.chip', sexRow).forEach(btn => {
      btn.onclick = () => {
        selectedSex = btn.dataset.sex;
        $$('.chip', sexRow).forEach(b => b.classList.toggle('on', b.dataset.sex === selectedSex));
      };
    });
  }

  // 选生日时实时显示年龄
  const birthEl = $('#p-dog-birth');
  const ageEl = $('#p-dog-age');
  if (birthEl && ageEl) {
    birthEl.oninput = () => { ageEl.textContent = ageLabel(birthEl.value); };
    birthEl.onchange = () => { ageEl.textContent = ageLabel(birthEl.value); };
  }

  // 常用出发地：自己改
  bindHomeEditor();

  const saveBtn = $('[data-save-profile]');
  if (saveBtn) saveBtn.onclick = async () => {
    const err = $('#prof-err');
    err.textContent = '';
    saveBtn.disabled = true;
    saveBtn.textContent = uiText('保存中…');
    try {
      const weightRaw = $('#p-dog-weight').value.trim();
      const patch = {
        display_name: $('#p-display-name').value.trim() || null,
        dog_name: $('#p-dog-name').value.trim() || null,
        dog_breed: $('#p-dog-breed').value.trim() || null,
        dog_weight: weightRaw ? Number(weightRaw) : null,
        dog_birth: $('#p-dog-birth').value || null,
        dog_sex: selectedSex,
        bio: $('#p-bio').value.trim() || null
      };
      if (!account.user) {
        // 未登录时先写本地
        try {
          walkStorage.setItem('walk:display_name', patch.display_name || '');
          walkStorage.setItem('walk:dog_name', patch.dog_name || '');
          walkStorage.setItem('walk:dog_sex', patch.dog_sex);
          walkStorage.setItem('walk:dog_birth', patch.dog_birth || '');
          if (patch.dog_breed) walkStorage.setItem('walk:dog_breed', patch.dog_breed);
          if (patch.dog_weight) walkStorage.setItem('walk:dog_weight', String(patch.dog_weight));
          if (patch.bio) walkStorage.setItem('walk:dog_bio', patch.bio);
        } catch {}
        journal.profile = patch;
        saveBtn.textContent = uiText('已保存（本机）');
        setTimeout(() => { saveBtn.textContent = uiText('保存'); saveBtn.disabled = false; }, 1200);
        render();
        return;
      }
      // 登录后写云端。如果线上表还没有某些列（比如 dog_birth），
      // 自动去掉那一列重试一次，不让整次保存失败。
      try {
        await saveProfile(patch);
      } catch (e1) {
        const msg = String((e1 && e1.message) || '');
        const missing = /dog_birth/i.test(msg) && /column|does not exist/i.test(msg);
        if (!missing) throw e1;
        const { dog_birth, ...rest } = patch;
        await saveProfile(rest);
        console.warn('dog_birth 列还不存在，本次只存了其它字段。跑一下 supabase-schema-v2.sql 就能补上。');
      }
      // 无论云端成不成，本机都留一份
      try {
        walkStorage.setItem('walk:dog_birth', patch.dog_birth || '');
        walkStorage.setItem('walk:dog_name', patch.dog_name || '');
        walkStorage.setItem('walk:dog_sex', patch.dog_sex);
      } catch {}
      saveBtn.textContent = uiText('已保存');
      setTimeout(() => { saveBtn.textContent = uiText('保存'); saveBtn.disabled = false; }, 1200);
      render();
    } catch (e) {
      err.textContent = uiText(String((e && e.message) || e));
      saveBtn.disabled = false;
      saveBtn.textContent = uiText('保存');
    }
  };

}

/* ---------------- 地点标记 ---------------- */
function openAddSpot(routeId) {
  const r = routeById(routeId);
  if (!r) return;
  if (!account.user) { openAuth(); return; }

  const sheet = $('#sheet');
  let kind = 'photo';
  let file = null;

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="${uiText('返回')}">${icon('back')}</button>
      <p class="sheet-title">${uiText('标记一个地方')}</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:6px">
      <h2>${escapeHTML(r.mine?r.title:uiText(r.title))}</h2>
      <p>${uiText('文字标记默认仅自己可见。添加照片需要主动选择公开。')}</p>
    </div>

    <div class="section">
      <div class="spot-photo" data-spot-photo>
        <div class="photo-empty">${icon('map')}<span>${uiText('点这里拍照或选图')}</span></div>
      </div>
      <input type="file" accept="image/*" capture="environment" data-spot-file hidden>
    </div>

    <div class="section">
      <h3>${uiText('这是什么')}</h3>
      <div class="chip-row" data-kind-row>
        ${SPOT_KINDS.map(k =>
          `<button class="chip ${k.id === 'photo' ? 'on' : ''}" data-kind="${k.id}">${uiText(k.label)}</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <label class="field">
        <span>${uiText('名字（可不填）')}</span>
        <input id="spot-name" type="text" placeholder="${uiText('例如 拐角那棵雨树')}">
      </label>
      <label class="field">
        <span>${uiText('说明')}</span>
        <textarea id="spot-note" class="note-input" rows="2"
          placeholder="${uiText('几点有阴凉？水碗在哪一侧？')}"></textarea>
      </label>
    </div>

    <div class="section">
      <label class="switch-row">
        <input type="checkbox" data-shared>
        <span>${uiText('公开此标记和照片，其他人可查看')}</span>
      </label>
    </div>

    <p class="auth-err" id="spot-err" role="alert"></p>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn primary full" data-save-spot>${uiText('保存标记')}</button>
    </div>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);

  const photoBox = $('[data-spot-photo]', sheet);
  const fileInput = $('[data-spot-file]', sheet);
  photoBox.onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    file = f;
    const url = URL.createObjectURL(f);
    photoBox.innerHTML = `<img src="${url}" alt="${uiText('预览')}">`;
  };

  $$('[data-kind]', sheet).forEach(b => b.onclick = () => {
    kind = b.dataset.kind;
    $$('[data-kind]', sheet).forEach(x => x.classList.toggle('on', x === b));
  });

  const save = $('[data-save-spot]', sheet);
  save.onclick = async () => {
    const err = $('#spot-err', sheet);
    err.textContent = '';
    save.disabled = true;
    save.textContent = uiText('保存中…');
    try {
      await addSpot({
        routeId: r.id,
        name: $('#spot-name', sheet).value.trim(),
        kind,
        note: $('#spot-note', sheet).value.trim(),
        file,
        shared: $('[data-shared]', sheet).checked
      });
      openRoute(r.id);
    } catch (e) {
      err.textContent = uiText(String((e && e.message) || e));
      save.disabled = false;
      save.textContent = uiText('保存标记');
    }
  };
}

function spotCardHTML(s) {
  const k = s.kind==="route"?{label:english()?"Route":"路线"}:spotKind(s.kind);
  const img = s.photo_path?.startsWith(s.user_id+'/') && /^[a-zA-Z0-9-]+\/[\w-]+\.jpg$/.test(s.photo_path) ? photoURL(s.photo_path) : '';
  const mine = account.user && s.user_id === account.user.id;
  return `
    <article class="spot-card">
      ${img ? `<div class="spot-img"><img src="${img}" alt="" loading="lazy"></div>` : ''}
      <div class="spot-body">
        <div class="spot-head">
          <span class="spot-kind">${uiText(k.label)}</span>
          ${!s.shared ? `<span class="spot-private">${uiText('仅自己')}</span>` : ''}
        </div>
        ${s.name ? `<p class="spot-name">${escapeHTML(s.name)}</p>` : ''}
        ${s.note ? `<p class="spot-note">${escapeHTML(s.note)}</p>` : ''}
        ${mine ? `<button class="spot-del" data-del-spot="${s.id}">${uiText('删除')}</button>` : ''}
      </div>
    </article>`;
}

function bindSpotDeletes() {
  $$('[data-del-spot]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (!confirm(uiText('删掉这个标记？'))) return;
    try {
      await deleteSpot(Number(b.dataset.delSpot));
      if (state.route) openRoute(state.route.id);
    } catch (err) { console.warn(err); }
  });
}

function bindWalkDeletes() {
  $$('[data-del-walk]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    e.preventDefault();
    if (!confirm(uiText('删掉这条记录？'))) return;
    const label = b.textContent;
    b.disabled = true;
    b.textContent = uiText('删除中…');
    try {
      await deleteWalk(Number(b.dataset.delWalk));
      try { await loadTrackList(); } catch (err) {}
      render();
    } catch (err) {
      const msg = String((err && err.message) || err);
      b.disabled = false;
      b.textContent = label;
      alert(/未登录/.test(msg) ? uiText('这条在云端，先登录才能删。') : (uiText('删除失败：') + uiText(msg)));
    }
  });
}
