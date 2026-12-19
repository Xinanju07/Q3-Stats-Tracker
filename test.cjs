const test = require('node:test');
const assert = require('node:assert/strict');
const tracker = require('./model.js');
const base = tracker.initial();
const first = {id: '751c475f-49c6-497b-8dce-23a3993b6f6b', updated: 1, date: '2026-07-01', title: 'A', note: ''};
const second = {...first, id: '051c475f-49c6-497b-8dce-23a3993b6f6b', date: '2026-08-01'};
const add = (local, ...entries) => tracker.merge(local, {entries}).state;
const one = add(base, first);
test('counts, date order and overflow', () => {
  assert.equal(tracker.summary(base).percent, 0);
  assert.equal(tracker.summary(one).percent, 10);
  const both = add({...one, goal: 1}, second);
  assert.deepEqual(tracker.summary(both), {list: [second,first], percent: 100});
});
test('independent devices merge without duplicates', () => {
  const merged = add(one, second);
  assert.deepEqual(add(merged, first, second), merged);
  assert.deepEqual(tracker.parse(JSON.stringify(merged)), merged);
  const changed = add(merged, {...first, updated: 2, title: 'B'});
  assert.equal(add(changed, first).entries[0].title, 'B');
});
test('old snapshots do not resurrect removed records', () => {
  const removed = add(one, {id:first.id, deleted:true, updated:3});
  assert.deepEqual(tracker.summary(add(removed, first)).list, []);
  assert.deepEqual(tracker.merge(one, removed).changes, {add:0, edit:0, remove:1});
});
test('invalid dates, duplicate IDs and invalid goals are rejected', () => {
  for (const bad of [{...base, goal:0}, {...one, entries:[first,first]}, {...base, entries:[{...first,date:'2026-02-29'}]}]) {
    assert.throws(() => tracker.parse(JSON.stringify(bad)));
  }
});
