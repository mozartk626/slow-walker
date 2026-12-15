// Run with node --test tests/route-picker.test.cjs. No network or browser required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

function picker() {
  const source = readFileSync(join(__dirname, '..', 'app.js'), 'utf8');
  const routes = [
    { id: 'a', walkMin: 40, shadePct: 70, transit: 'none', offleash: true, covered: true, verified: false },
    { id: 'b', walkMin: 41, shadePct: 80, transit: 'grab-home', covered: true, verified: true },
    { id: 'c', walkMin: 20, shadePct: 60, transit: 'none', verified: true }
  ].map(r => ({ mood: [], water: [], ...r }));
  const state = { filters: new Set(), visited: new Set() };
  const logic = source.slice(source.indexOf('function scoreRoute'), source.indexOf('/* ---------------- views'));
  const api = vm.runInNewContext(logic + '\n({ filteredRoutes, recommendationPool })', { state, ROUTES: routes });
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
