const test = require('node:test');
const assert = require('node:assert/strict');
const tracker = require('./model.js');
const initial = {version:2,name:'我们的进度',percent:0,history:[],rewards:[]};
const adjust = (delta,id) => ({type:'adjust',delta,id,reason:'散步',at:new Date().toISOString()});
test('positive and negative fractions preserve exact tenths and previous values', () => {
  let state = tracker.change(initial,adjust(10.1,1));
  state = tracker.change(state,adjust(-0.2,2));
  assert.equal(state.percent,9.9);
  assert.equal(state.history[0].from,10.1);
  assert.equal(state.history[0].to,9.9);
  assert.equal(state.history[0].reason,'散步');
  assert.equal(initial.percent,0);
  assert.equal(tracker.change(state,adjust(-0.2,2)),state);
});
test('enforce progress bounds', () => {
  for (const n of [-1,0,101,NaN]) assert.throws(() => tracker.change(initial,adjust(n,1)));
  const full = tracker.change(initial,adjust(100,1));
  assert.throws(() => tracker.change(full,adjust(1,2)));
  assert.equal(tracker.change(full,adjust(-100,2)).percent,0);
});
test('renaming preserves progress and logs the old name', () => {
  const next = tracker.change({...initial,percent:65},{id:1,type:'rename',name:'约会计划'});
  assert.equal(next.name,'约会计划');
  assert.equal(next.percent,65);
  assert.equal(next.history[0].from,initial.name);
});
test('past rewards have dates, descriptions and local image paths', () => {
  const reward = {id:1,type:'reward',description:'A',date:'2026-12-18',image:'photos/051c475f-49c6-497b-8dce-23a3993b6f6b.jpg'};
  const next = tracker.change(tracker.change(initial,reward),{...reward,id:2,date:'2026-12-17'});
  assert.equal(next.rewards[0].id,1);
  assert.equal(next.history.length,2);
  assert.throws(() => tracker.change(initial,{...reward,image:'https://example.org/a.jpg'}));
});
