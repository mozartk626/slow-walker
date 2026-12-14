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
      <button class="back" data-close aria-label="返回">${icon('back')}</button>
      <p class="sheet-title">记一笔</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:6px">
      <h2>${r.title}</h2>
      <p>${fmtDate(todayISO())} · ${r.distanceKm} km</p>
    </div>

    <div class="section">
      <h3>走了多久</h3>
      <div class="chip-row" data-minutes-row>
        ${[20, 30, 45, 60, 90].map(m =>
          `<button class="chip ${m === r.walkMin ? 'on' : ''}" data-min="${m}">${m} 分钟</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <h3>这趟是什么感觉</h3>
      <div class="chip-row" data-mood-row>
        ${moods.map(m =>
          `<button class="chip" data-logmood="${m.id}">${m.label}</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <h3>随手记</h3>
      <textarea class="note-input" data-note rows="3"
        placeholder="今天${(journal.profile && journal.profile.dog_sex === 'female') ? '她' : (journal.profile && journal.profile.dog_sex === 'male') ? '他' : localDogPronoun()}看到什么了？哪里特别好玩？"></textarea>
    </div>

    <p class="auth-err" id="log-err" role="alert"></p>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn primary full" data-save-walk>存下来</button>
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
    save.textContent = '保存中…';
    try {
      const note = $('[data-note]', sheet).value.trim();
      const wx = state.weather
        ? `${state.weather.forecast} · ${Math.round(state.weather.tempC)}°C`
        : null;
      await addWalk({ routeId: r.id, minutes, mood, note, weather: wx });
      closeSheet();
      render();
    } catch (e) {
      err.textContent = String((e && e.message) || e);
      save.disabled = false;
      save.textContent = '存下来';
    }
  };
}

/* ---------------- 打卡记录卡片 ---------------- */
function walkCardHTML(w) {
  const pronoun = (journal.profile && journal.profile.dog_sex === 'female') ? '她' : (journal.profile && journal.profile.dog_sex === 'male') ? '他' : localDogPronoun();
  const r = routeById(w.route_id);
  const title = r ? r.title : (w.route_id || '和' + pronoun + '出门走走');
  const m = moodLabel(w.mood);
  return `
    <article class="walk-card">
      <div class="walk-top">
        <span class="walk-date">${fmtDate(w.walked_on)}</span>
        ${w.minutes ? `<span class="walk-min">${w.minutes} 分钟</span>` : ''}
        ${m ? `<span class="walk-mood">${m}</span>` : ''}
      </div>
      <p class="walk-title">${escapeHTML(title)}</p>
      ${w.note ? `<p class="walk-note">${escapeHTML(w.note)}</p>` : ''}
      ${w.weather ? `<p class="walk-wx">${escapeHTML(w.weather)}</p>` : ''}
      <button class="walk-del" data-del-walk="${w.id}" aria-label="删除">删除</button>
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
  if (!iso) return '填了生日，这里会算出年龄';
  const b = new Date(iso + 'T00:00:00');
  if (isNaN(b.getTime())) return '';
  const now = new Date();
  if (b > now) return '生日还没到呢';
  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months -= 1;
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y <= 0) return `${m} 个月大`;
  return m ? `${y} 岁 ${m} 个月` : `${y} 岁`;
}

/* 资料页里「家的位置」编辑器：搜地名 → 用户点选 → 存本地并刷新顶部 */
function bindHomeEditor() {
  const btn = $('[data-edit-home]');
  const box = $('#p-home-search');
  const q = $('#p-home-q');
  const results = $('#p-home-results');
  const labelEl = $('#p-home-label');
  if (!btn || !box || !q || !results) return;

  const setHome = (label, lat, lng) => {
    try {
      localStorage.setItem('walk:home', label);
      localStorage.setItem('walk:home_lat', String(lat));
      localStorage.setItem('walk:home_lng', String(lng));
    } catch {}
    if (labelEl) labelEl.textContent = label;
    if (typeof applyHome === 'function') applyHome();
    box.hidden = true;
    q.value = '';
    results.innerHTML = '';
    if (typeof loadWeather === 'function') loadWeather();
  };

  btn.onclick = () => {
    box.hidden = !box.hidden;
    if (!box.hidden) { q.value = ''; results.innerHTML = ''; setTimeout(() => q.focus(), 60); }
  };

  let timer = null;
  const search = async () => {
    const text = (q.value || '').trim();
    if (text.length < 2) { results.innerHTML = ''; return; }
    results.innerHTML = `<p class="ob-home-tip">正在找…</p>`;
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(text)}`,
        { headers: { 'Accept': 'application/json' } }
      );
      const list = await r.json();
      if (!Array.isArray(list) || !list.length) {
        results.innerHTML = `<p class="ob-home-tip">没找到，换个说法试试</p>`;
        return;
      }
      results.innerHTML = list.map((it, i) => {
        const main = (it.display_name || '').split(',').slice(0, 2).join(' · ');
        const sub = (it.display_name || '').split(',').slice(2, 4).join(', ');
        return `<button type="button" class="ob-home-result" data-i="${i}">
          <b>${escapeHTML(main)}</b><span>${escapeHTML(sub)}</span></button>`;
      }).join('');
      $$('[data-i]', results).forEach(b => {
        b.onclick = () => {
          const it = list[Number(b.dataset.i)];
          const main = (it.display_name || '').split(',').slice(0, 2).join(' · ');
          setHome(main, Number(it.lat), Number(it.lon));
        };
      });
    } catch {
      results.innerHTML = `<p class="ob-home-tip">网络没通，稍后再试</p>`;
    }
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 420); });
}

/* ---------------- 个人页 ---------------- */
function renderProfile() {
  const p = journal.profile || {};
  const u = account.user || {};
  const st = walkStats();
  const signedIn = account.status === 'signed-in';
  const pronoun = p.dog_sex === 'female' ? '她' : p.dog_sex === 'male' ? '他' : localDogPronoun();

  const avatar = photoURL(p.dog_photo_path);
  const owner = photoURL(p.avatar_path);

  return `
  <div class="hero" style="aspect-ratio:4/3;max-height:260px">
    <img src="art/seated.png" alt="" style="object-position:center 30%">
  </div>
  <div class="section" style="padding-top:18px">
    <h2 style="margin:0;font-family:var(--serif);font-size:26px;font-weight:400;letter-spacing:-.01em">我，和${pronoun}</h2>
    <p style="margin:6px 0 0;font-size:13px;color:var(--ink-2)">每天那半小时，是我们两个的。</p>
  </div>

  ${!signedIn ? `
  <div class="section">
    <div class="note-box info">${icon('info')}<span>现在填的资料会先存在这台手机上。登录之后会自动同步到云端，换手机也不会丢。</span></div>
  </div>` : ''}

  <div class="section">
    <div class="dog-card">
      <div class="dog-photo" data-dog-photo>
        ${avatar ? `<img src="${avatar}" alt="${pronoun}的照片" style="object-position:center 25%">` : `
          <div class="photo-empty">
            ${icon('paw')}
            <span>加一张照片</span>
          </div>`}
      </div>
      <div class="dog-meta">
        <p class="dog-name">${p.dog_name || localDogName()}</p>
        <p class="dog-sub">${[p.dog_breed, p.dog_weight ? p.dog_weight + ' kg' : '', p.dog_sex === 'female' ? '女孩' : p.dog_sex === 'male' ? '男孩' : ''].filter(Boolean).join(' · ') || '点下面补上资料'}</p>
        ${p.bio ? `<p class="dog-bio">${escapeHTML(p.bio)}</p>` : ''}
      </div>
    </div>
    <input type="file" accept="image/*" data-dog-file hidden>
  </div>

  <div class="section">
    <div class="stats-grid">
      <div class="stat"><p class="k">出门次数</p><p class="v">${st.count}<small>次</small></p></div>
      <div class="stat"><p class="k">累计时长</p><p class="v">${Math.floor(st.totalMin / 60)}<small>h ${st.totalMin % 60}m</small></p></div>
      <div class="stat"><p class="k">连续天数</p><p class="v">${st.streak}<small>天</small></p></div>
      <div class="stat"><p class="k">去过路线</p><p class="v">${st.routeCount}<small>条</small></p></div>
    </div>
  </div>

  <div class="section">
    <h3>${pronoun}的资料</h3>
    <div class="form-grid">
      <label class="field">
        <span>名字</span>
        <input id="p-dog-name" type="text" value="${escapeHTML(p.dog_name || localStorage.getItem('walk:dog_name') || '')}" placeholder="它叫什么">
      </label>
      <label class="field">
        <span>品种</span>
        <input id="p-dog-breed" type="text" value="${escapeHTML(p.dog_breed || localStorage.getItem('walk:dog_breed') || '')}" placeholder="例如 中型混种">
      </label>
      <label class="field">
        <span>体重 (kg)</span>
        <input id="p-dog-weight" type="number" inputmode="numeric" value="${p.dog_weight || localStorage.getItem('walk:dog_weight') || ''}" placeholder="23">
      </label>
      <label class="field">
        <span>生日</span>
        <input id="p-dog-birth" type="date" value="${toDateInput(p.dog_birth || localStorage.getItem('walk:dog_birth'))}">
        <small id="p-dog-age" style="display:block;margin-top:6px;font-size:12px;color:var(--ink-2)">${ageLabel(p.dog_birth || localStorage.getItem('walk:dog_birth'))}</small>
      </label>
    </div>
    <div class="field">
      <span>性别（影响 App 里的称呼）</span>
      <div class="chip-row" id="p-dog-sex-row">
        <button type="button" class="chip ${(p.dog_sex === 'female' || (!p.dog_sex && localStorage.getItem('walk:dog_sex') === 'female')) ? 'on' : ''}" data-sex="female">女孩（她）</button>
        <button type="button" class="chip ${(p.dog_sex === 'male' || (!p.dog_sex && localStorage.getItem('walk:dog_sex') === 'male')) ? 'on' : ''}" data-sex="male">男孩（他）</button>
        <button type="button" class="chip ${(p.dog_sex === 'other' || (!p.dog_sex && localStorage.getItem('walk:dog_sex') !== 'female' && localStorage.getItem('walk:dog_sex') !== 'male')) ? 'on' : ''}" data-sex="other">它</button>
      </div>
    </div>
    <label class="field">
      <span>一句介绍</span>
      <textarea id="p-bio" class="note-input" rows="2"
        placeholder="它喜欢什么，怕什么">${escapeHTML(p.bio || localStorage.getItem('walk:dog_bio') || '')}</textarea>
    </label>
    <p class="auth-err" id="prof-err" role="alert"></p>
    <button class="btn primary full" data-save-profile>保存</button>
  </div>

  <div class="section">
    <h3>家的位置</h3>
    <p style="margin:0 0 10px;font-size:13px;color:var(--ink-2)">用来算路线离你多远、天气按哪个区报。随时可以改。</p>
    <div class="ob-home-box">
      <div class="ob-home-state">
        <span class="ob-home-dot ok"></span>
        <span id="p-home-label">${escapeHTML(localStorage.getItem('walk:home') || 'Jalan Mutiara')}</span>
      </div>
      <div class="ob-home-actions">
        <button type="button" class="ob-home-change" data-edit-home>改一下位置</button>
      </div>
      <div class="ob-home-search" id="p-home-search" hidden>
        <input id="p-home-q" type="search" placeholder="输入地名，例如 Tanglin / 东海岸" autocomplete="off">
        <div class="ob-home-results" id="p-home-results"></div>
      </div>
    </div>
  </div>

  ${signedIn ? `
  <div class="section">
    <h3>账号与同步</h3>
    <div class="timeline">
      <div class="tl-item">
        <p class="tl-name">${u.email || ''}</p>
        <p class="tl-meta">${account.syncState === 'synced' ? '已同步' : '同步待重试'}</p>
      </div>
    </div>
    <button class="btn ghost full" data-signout-profile style="margin-top:12px">退出登录</button>
  </div>` : `
  <div class="section">
    <div class="note-box info">${icon('info')}<span>登录之后，${pronoun}的资料会同步到云端，换手机也不会丢。</span></div>
  </div>`}
  `;
}

function bindProfile() {
  const fileInput = $('[data-dog-file]');
  const photoBox = $('[data-dog-photo]');
  if (photoBox && fileInput) {
    photoBox.onclick = () => {
      if (!account.user) { openAuth(); return; }
      fileInput.click();
    };
    fileInput.onchange = async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      photoBox.innerHTML = `<div class="photo-empty"><span>上传中…</span></div>`;
      try {
        const old = journal.profile && journal.profile.dog_photo_path;
        const path = await uploadPhoto(f, 'dog');
        await saveProfile({ dog_photo_path: path });
        if (old) await removePhoto(old);
        render();
      } catch (e) {
        photoBox.innerHTML = `<div class="photo-empty"><span>失败，再试</span></div>`;
        console.warn(e);
      }
    };
  }

  const sexRow = $('#p-dog-sex-row');
  let selectedSex = (journal.profile && journal.profile.dog_sex) || localStorage.getItem('walk:dog_sex') || 'other';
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

  // 家的位置：自己改
  bindHomeEditor();

  const saveBtn = $('[data-save-profile]');
  if (saveBtn) saveBtn.onclick = async () => {
    const err = $('#prof-err');
    err.textContent = '';
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中…';
    try {
      const weightRaw = $('#p-dog-weight').value.trim();
      const patch = {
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
          localStorage.setItem('walk:dog_name', patch.dog_name || '');
          localStorage.setItem('walk:dog_sex', patch.dog_sex);
          localStorage.setItem('walk:dog_birth', patch.dog_birth || '');
          if (patch.dog_breed) localStorage.setItem('walk:dog_breed', patch.dog_breed);
          if (patch.dog_weight) localStorage.setItem('walk:dog_weight', String(patch.dog_weight));
          if (patch.bio) localStorage.setItem('walk:dog_bio', patch.bio);
        } catch {}
        saveBtn.textContent = '已保存（本机）';
        setTimeout(() => { saveBtn.textContent = '保存'; saveBtn.disabled = false; }, 1200);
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
        localStorage.setItem('walk:dog_birth', patch.dog_birth || '');
        localStorage.setItem('walk:dog_name', patch.dog_name || '');
        localStorage.setItem('walk:dog_sex', patch.dog_sex);
      } catch {}
      saveBtn.textContent = '已保存';
      setTimeout(() => { saveBtn.textContent = '保存'; saveBtn.disabled = false; }, 1200);
      render();
    } catch (e) {
      err.textContent = String((e && e.message) || e);
      saveBtn.disabled = false;
      saveBtn.textContent = '保存';
    }
  };

  const out = $('[data-signout-profile]');
  if (out) out.onclick = async () => {
    await signOut();
    journal.walks = [];
    journal.profile = null;
    render();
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
      <button class="back" data-close aria-label="返回">${icon('back')}</button>
      <p class="sheet-title">标记一个地方</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:6px">
      <h2>${r.title}</h2>
      <p>拍下来，别人走这条路时也能看到。</p>
    </div>

    <div class="section">
      <div class="spot-photo" data-spot-photo>
        <div class="photo-empty">${icon('map')}<span>点这里拍照或选图</span></div>
      </div>
      <input type="file" accept="image/*" capture="environment" data-spot-file hidden>
    </div>

    <div class="section">
      <h3>这是什么</h3>
      <div class="chip-row" data-kind-row>
        ${SPOT_KINDS.map(k =>
          `<button class="chip ${k.id === 'photo' ? 'on' : ''}" data-kind="${k.id}">${k.label}</button>`
        ).join('')}
      </div>
    </div>

    <div class="section">
      <label class="field">
        <span>名字（可不填）</span>
        <input id="spot-name" type="text" placeholder="例如 拐角那棵雨树">
      </label>
      <label class="field">
        <span>说明</span>
        <textarea id="spot-note" class="note-input" rows="2"
          placeholder="几点有阴凉？水碗在哪一侧？"></textarea>
      </label>
    </div>

    <div class="section">
      <label class="switch-row">
        <input type="checkbox" data-shared checked>
        <span>公开，推荐给走这条路的人</span>
      </label>
    </div>

    <p class="auth-err" id="spot-err" role="alert"></p>

    <div class="actions" style="padding-bottom:8px">
      <button class="btn primary full" data-save-spot>保存标记</button>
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
    photoBox.innerHTML = `<img src="${url}" alt="预览">`;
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
    save.textContent = '保存中…';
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
      err.textContent = String((e && e.message) || e);
      save.disabled = false;
      save.textContent = '保存标记';
    }
  };
}

function spotCardHTML(s) {
  const k = spotKind(s.kind);
  const img = photoURL(s.photo_path);
  const mine = account.user && s.user_id === account.user.id;
  return `
    <article class="spot-card">
      ${img ? `<div class="spot-img"><img src="${img}" alt="" loading="lazy"></div>` : ''}
      <div class="spot-body">
        <div class="spot-head">
          <span class="spot-kind">${k.label}</span>
          ${!s.shared ? '<span class="spot-private">仅自己</span>' : ''}
        </div>
        ${s.name ? `<p class="spot-name">${escapeHTML(s.name)}</p>` : ''}
        ${s.note ? `<p class="spot-note">${escapeHTML(s.note)}</p>` : ''}
        ${mine ? `<button class="spot-del" data-del-spot="${s.id}">删除</button>` : ''}
      </div>
    </article>`;
}

function bindSpotDeletes() {
  $$('[data-del-spot]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (!confirm('删掉这个标记？')) return;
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
    if (!confirm('删掉这条记录？')) return;
    const label = b.textContent;
    b.disabled = true;
    b.textContent = '删除中…';
    try {
      await deleteWalk(Number(b.dataset.delWalk));
      try { await loadTrackList(); } catch (err) {}
      render();
    } catch (err) {
      const msg = String((err && err.message) || err);
      b.disabled = false;
      b.textContent = label;
      alert(/未登录/.test(msg) ? '这条在云端，先登录才能删。' : ('删除失败：' + msg));
    }
  });
}
