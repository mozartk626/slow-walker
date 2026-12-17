// Run with node --test tests/route-picker.test.cjs. No network or browser required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

function picker(home = false) {
  const source = readFileSync(join(__dirname, '..', 'app.js'), 'utf8');
  const routes = [
    { id: 'a', walkMin: 40, shadePct: 70, transit: 'none', offleash: true, covered: true, verified: false },
    { id: 'b', walkMin: 41, shadePct: 80, transit: 'grab-home', covered: true, verified: true },
    { id: 'c', walkMin: 20, shadePct: 60, transit: 'none', verified: true }
  ].map(r => ({ mood: [], water: [], ...r }));
  const state = { filters: new Set(), visited: new Set() };
  const logic = source.slice(source.indexOf('function pawRisk'), source.indexOf('/* ---------------- views'));
  const today = source.slice(source.indexOf('function todayPool'), source.indexOf('function renderToday'));
  const api = vm.runInNewContext(logic + today + '\n({ filteredRoutes, recommendationPool, todayPool, pawRisk, scoreRoute })', { state, ROUTES: routes, HOME: { configured:home }, HERE:{}, routeOrigin:()=>home || null, routeWeather:()=>state.weather, routeHomeKm: r => r.km ?? null });
  return { state, routes, ...api };
}

test('time and shade include exact limits, and all selected conditions apply', () => {
  const { state, filteredRoutes } = picker();
  state.minutes = 40;
  state.filters.add('shade').add('nowalk').add('offleash');
  assert.deepEqual(filteredRoutes().map(r => r.id), ['a']);
  state.visited.add('a');
  state.filters.add('new');
  assert.equal(filteredRoutes().length, 0);
});

test('rain only promotes confirmed cover inside the filtered list', () => {
  const { state, filteredRoutes, recommendationPool } = picker();
  state.mood = 'rain';
  assert.deepEqual(recommendationPool(filteredRoutes()).map(r => r.id), ['b']);
  state.minutes = 40;
  assert.equal(recommendationPool(filteredRoutes()).length, 0);
  state.minutes = 0;
  state.filters.add('nowalk');
  assert.equal(recommendationPool(filteredRoutes()).length, 0);
});

test('run requires an off-leash area and water remains a strict condition', () => {
  const { state, filteredRoutes } = picker();
  state.mood = 'run';
  assert.deepEqual(filteredRoutes().map(r => r.id), ['a']);
  state.filters.add('water');
  assert.equal(filteredRoutes().length, 0);
});

test('heat prompts use the displayed estimate', () => {
  const { pawRisk } = picker();
  assert.deepEqual([39,40,44,45,48].map(pavementC => pawRisk({pavementC})), [0,1,1,2,2]);
});

test('today falls back to planning without promoting unverified cover', () => {
  const { state, routes, todayPool } = picker();
  state.weather = { rainRisk: 0.9 };
  assert.deepEqual(Array.from(todayPool(), r => r.id), ['b']);
  routes[1].verified = false;
  assert.deepEqual(Array.from(todayPool(), r => r.id), ['c']);
  routes[2].verified = false;
  assert.equal(todayPool().length, 3);
});

test('without preferences shade and duration affect ranking', () => {
  const { scoreRoute, routes } = picker();
  const route = routes[2];
  assert(scoreRoute(route) > scoreRoute({...route, shadePct: 10}));
  assert(scoreRoute(route) > scoreRoute({...route, walkMin: 60}));
});

test('home range is enforced before verification, including in rain', () => {
  const { state, routes, todayPool, filteredRoutes } = picker(true);
  routes[0].km = 2;
  routes[1].km = 5;
  routes[2].km = 9;
  state.weather = {rainRisk:0.9};
  assert.deepEqual(Array.from(todayPool(),r => r.id), ['a']);
  for (const [range,id] of [['local','a'],['near','b'],['far','c']]) {
    state.range = range;
    assert.deepEqual(filteredRoutes().map(r => r.id), [id]);
  }
  routes[0].km = null;
  assert.equal(todayPool().length,0);
});
