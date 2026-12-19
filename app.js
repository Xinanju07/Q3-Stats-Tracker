'use strict';

const $ = id => document.getElementById(id);
const key = 'q3-stats-tracker:v1';
let state = tracker.initial();
let current = null;
let timer;

function today() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function notify(message) {
  clearTimeout(timer);
  const notice = $('notice');
  (document.querySelector('dialog[open]') || document.body).append(notice);
  notice.textContent = message;
  timer = setTimeout(() => { notice.textContent = ''; }, 3300);
}

function read() {
  const raw = localStorage.getItem(key);
  return raw === null ? tracker.initial() : tracker.parse(raw);
}

function refresh() {
  try {
    state = read();
    render();
  } catch {
    notify('无法读取本机数据，请检查浏览器存储设置。');
  }
}

function save(next, message) {
  try {
    const latest = read();
    if (JSON.stringify(latest) !== JSON.stringify(state)) {
      state = latest;
      render();
      throw Error('Changed');
    }
    const safe = tracker.parse(JSON.stringify(next));
    localStorage.setItem(key, JSON.stringify(safe));
    state = safe;
  } catch (error) {
    notify(error.message === 'Changed' ? '另一页面更新了记录，请关闭后重试。' : '未保存，请检查浏览器存储空间和权限。');
    return;
  }
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  render();
  notify(message);
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + name);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

function render() {
  const {list, percent} = tracker.summary(state);
  $('done').textContent = $('count').textContent = list.length;
  $('target').textContent = state.goal;
  $('percent').textContent = $('fill').style.width = percent + '%';
  $('progress').setAttribute('aria-valuenow', percent);
  $('progress').setAttribute('aria-valuetext', '已完成 ' + list.length + ' 件，目标 ' + state.goal + ' 件');
  $('empty').hidden = list.length > 0;
  const rows = document.createDocumentFragment();
  for (const item of list) {
    const li = document.createElement('li');
    const row = document.createElement('button');
    row.className = 'row';
    const tick = document.createElement('span');
    tick.className = 'tick';
    tick.append(icon('check'));
    const copy = document.createElement('span');
    copy.className = 'copy';
    const title = document.createElement('strong');
    title.textContent = item.title;
    copy.append(title);
    if (item.note) {
      const note = document.createElement('span');
      note.textContent = item.note;
      copy.append(note);
    }
    const time = document.createElement('time');
    time.dateTime = item.date;
    time.textContent = item.date.replaceAll('-', '.');
    row.append(tick, copy, time, icon('pen'));
    row.onclick = () => edit(item);
    li.append(row);
    rows.append(li);
  }
  $('entries').replaceChildren(rows);
}

for (const dialog of document.querySelectorAll('dialog')) {
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'dismiss';
  close.setAttribute('aria-label', '关闭');
  close.append(icon('close'));
  close.onclick = () => dialog.close();
  dialog.append(close);
}

function confirmAction(title, explanation, label, run, danger = false) {
  $('ask').textContent = title;
  $('explain').textContent = explanation;
  $('confirm').textContent = label;
  $('confirm').classList.toggle('danger', danger);
  $('confirm').onclick = run;
  $('cancel').onclick = () => $('promptBox').close();
  $('promptBox').showModal();
}

function edit(item = null) {
  current = item;
  $('editorTitle').textContent = item ? '编辑记录' : '记一件';
  $('title').value = item?.title || '';
  $('date').max = today();
  $('date').value = item?.date || today();
  if (item && item.date > today()) $('date').max = item.date;
  $('note').value = item?.note || '';
  $('remove').hidden = !item;
  $('editor').showModal();
}
$('add').onclick = $('empty').onclick = () => edit();
$('entryForm').onsubmit = event => {
  event.preventDefault();
  const title = $('title').value.trim();
  if (!title) {
    $('title').focus();
    notify('写下你们一起完成的事吧。');
    return;
  }
  const item = {
    id: current?.id || crypto.randomUUID(),
    updated: Math.max(Date.now(), (current?.updated || 0) + 1),
    title, date: $('date').value, note: $('note').value.trim()
  };
  const next = tracker.merge(state, {entries: [item]}).state;
  const reached = !current && tracker.summary(next).list.length === next.goal;
  save(next, reached ? '目标达成！' : current ? '记录已更新' : '已记下这件事');
};

$('remove').onclick = () => {
  confirmAction('删除这条记录？', '删除后，已完成的件数会减少一件。', '确认删除', () => {
    const item = {id: current.id, updated: Math.max(Date.now(), current.updated + 1), deleted: true};
    save(tracker.merge(state, {entries: [item]}).state, '记录已删除');
  }, true);
};
$('goalEdit').onclick = () => {
  $('amount').value = state.goal;
  $('goal').showModal();
  $('amount').select();
};
$('goalForm').onsubmit = event => {
  event.preventDefault();
  save({...state, goal: $('amount').valueAsNumber}, '目标已更新');
};

$('transfer').onclick = () => $('backup').showModal();
$('download').onclick = () => {
  const file = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'Q3-' + today() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
$('load').onclick = () => $('file').click();
$('file').onchange = async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 25000000) throw Error('Size');
    const incoming = tracker.parse(await file.text());
    if (!$('backup').open) return;
    const {state: next, changes: {add, edit, remove}} = tracker.merge(state, incoming);
    if (!state.entries.length && state.goal === 10) next.goal = incoming.goal;
    const summary = '新增 ' + add + ' 件，更新 ' + edit + ' 件，删除 ' + remove +
      ' 件。重复记录保留最后修改的版本。合并后目标为 ' + next.goal + ' 件。';
    confirmAction('合并这份备份？', summary, '确认合并', () => save(next, '备份已合并'));
  } catch {
    notify('未导入，请选择本站导出的 JSON 备份（最大 25 MB）。');
  }
};

window.addEventListener('storage', event => {
  if ((event.key === key || event.key === null) && !document.querySelector('dialog[open]')) refresh();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) refresh();
  });
}
refresh();
