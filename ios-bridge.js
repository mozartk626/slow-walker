// Only bundled by the iOS build. Core Location writes independently of JS timers.
window.nativeWalk = (() => {
  const plugin = window.Capacitor?.Plugins?.WalkLocation;
  let offset = 0, busy = false;
  async function receive(stop = false, restoring = false) {
    if (!GPS.active || GPS.owner !== walkOwner() || (!stop && !restoring && (document.hidden || busy || GPS.paused))) return;
    const generation = GPS.generation;
    busy = true;
    try {
      const reply = await plugin[stop ? 'pause' : 'read']({owner:GPS.owner,offset});
      if (generation !== GPS.generation || GPS.owner !== walkOwner()) return;
      const wasPaused = GPS.paused;
      GPS.paused = false;
      GPS.batching = true;
      try {
        for (const row of reply.rows) {
          if (row.timestamp <= GPS.lastFixAt) continue;
          if (row.segmentStart) GPS.breakSegment = true;
          gpsOnPoint({coords:row,timestamp:row.timestamp});
        }
        offset = reply.offset;
      } finally {
        GPS.batching = false;
        GPS.paused = wasPaused;
      }
      GPS.error = reply.warning || (!reply.precise ? uiText('请在系统设置中开启精确位置') : null);
      if (restoring) return reply.running;
      if (!reply.running && !stop) {
        GPS.elapsed = gpsElapsedMs();
        GPS.paused = true;
        GPS.error ||= uiText('定位已停止，请点继续');
      }
      if (reply.rows.length) await saveDraft();
      gpsOnUpdate();
    } finally { busy = false; }
  }

  async function begin() {
    if (!plugin) throw new Error('原生定位组件未加载，请重新打开 App。');
    if (GPS.owner !== walkOwner()) throw new Error('请切回开始记录的账号。');
    await plugin.begin({owner:GPS.owner,elapsed:GPS.elapsed / 1000,english:english()});
    GPS.generation++;
    GPS.paused = false;
    GPS.error = null;
    GPS.resumedAt = Date.now();
    GPS.lastFixAt = 0;
    GPS.stillAt = 0;
    GPS.motionState = null;
    GPS.breakSegment = true;
    GPS.lastStationary = null;
    gpsOnUpdate();
  }

  async function start(draft) {
    offset = 0;
    GPS.lastFixAt = Date.parse(GPS.points.at(-1)?.at) || 0;
    GPS.paused = true;
    if (!plugin) throw new Error('原生定位组件未加载。');
    if (draft) {
      // Re-read after WebView/process loss. Existing points are deduplicated by timestamp.
      const running = await receive(false, true);
      const now = Date.now();
      const end = running ? now : GPS.lastFixAt;
      GPS.paused = !running;
      GPS.resumedAt = now;
      if (draft.nativeRunning && end > draft.checkpoint) GPS.elapsed += end - draft.checkpoint;
      await saveDraft();
    } else {
      await plugin.clear({owner:GPS.owner});
      await TrackStore.saveLocal({...gpsSnapshot(),nativeRunning:true});
      try { await begin(); }
      catch (error) { await TrackStore.deleteLocal(draftKey()); throw error; }
    }
  }
  async function pause() {
    GPS.generation++;
    const elapsed = gpsElapsedMs();
    await receive(true);
    GPS.elapsed = elapsed;
    GPS.paused = true;
    await saveDraft();
    gpsOnUpdate();
  }
  async function clear() {
    if (GPS.owner !== walkOwner()) return;
    await plugin.clear({owner:GPS.owner});
  }
  function poll() {
    if (GPS.active && !GPS.paused && !GPS.transition && !GPS.starting) {
      receive().catch(() => { GPS.error=uiText('暂时无法读取定位点，正在重试'); gpsOnUpdate(); });
    }
  }
  document.addEventListener('visibilitychange',poll);
  async function isRunning() {
    if (!plugin) return false;
    const owner = walkOwner();
    const state = await plugin.recordingState({owner});
    return owner === walkOwner() && state.running;
  }
  return {start,begin,pause,clear,poll,isRunning};
})();

// Keep the map in the fixed recording pane. A detached sheet must never obscure the next screen.
window.walkMap = (() => {
  const plugin = window.Capacitor?.Plugins?.WalkMap;
  if (!plugin) return null;
  let box, count = -1, height = 0;
  function payload(pts, analysis) {
    const turns = new Set(analysis.turns), gaps = new Set(analysis.breaks);
    return pts.map((p,i)=>[+p.lat,+p.lng,...paceRGB(analysis.speeds[i]),+gaps.has(i),+turns.has(i)]);
  }
  function hide() {
    if (box) plugin.hide().catch(()=>{});
    box = null;
    count = -1;
  }
  function update() {
    const pane = document.querySelector('#gps-map');
    if (!pane || !GPS.active || document.querySelector('.gps-confirm,.gps-fatal,dialog.finds[open]')) { hide(); return; }
    if (!GPS.points.length || !pane.clientHeight || document.hidden) return;
    const h = (pane.clientHeight-20)/window.innerHeight;
    if (box === pane && count === GPS.points.length && height === h) return;
    box = pane;
    height = h;
    count = GPS.points.length;
    plugin.show({english:english(),height:h,guide:(GPS.guide||[]).map(p=>[p.lat,p.lng]),points:payload(GPS.points,trackAnalysis(GPS.points))}).catch(hide);
  }
  new MutationObserver(update).observe(document.querySelector('#sheet'),{childList:true});
  window.addEventListener('resize',update);
  document.addEventListener('visibilitychange',update);
  async function review(pts,analysis,index) {
    try {
      await plugin.show({english:english(),review:true,points:payload(pts.slice(0,index+1),analysis),
        title:index===pts.length-1 ? uiText('散步路线') : uiText('走到这里')});
    } catch { alert(uiText('暂时无法打开地图，仍可在日记里回放轨迹。')); }
  }
  async function atlas(entries,title) {
    const points = entries.flatMap(({legs})=>legs.flatMap(leg=>
      leg.map((p,i)=>[p.lat,p.lng,34,129,110,i===0?1:0,0])));
    try { await plugin.show({english:english(),review:true,atlas:true,title,points}); }
    catch { alert(uiText('暂时无法打开地图，仍可在日记里回放轨迹。')); }
  }
  return {update,hide,review,atlas};
})();
