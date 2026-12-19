'use strict';
const $ = id => document.getElementById(id);
const owner = 'Xinanju07';
const repo = owner + '/Q3-Stats-Tracker';
const raw = 'https://raw.githubusercontent.com/' + repo + '/data/';
const api = 'https://api.github.com/repos/' + repo;
let token = '', state, busy = false, polling = false, generation = 0;
let timer, previewURL, pending;
const pages = ['home','history','rewards','admin'];
const today = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);

function route() {
  const route = pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  for (const id of pages) {
    $(id).hidden = id !== route;
    const link = document.querySelector('nav a[href="#' + id + '"]');
    if (link) {
      if (route === id) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  if (route !== 'admin') $('token').value = '';
  window.scrollTo(0,0);
}
function notify(message, duration = 3300) {
  clearTimeout(timer);
  const node = $('notice');
  (document.querySelector('dialog[open]') || document.body).append(node);
  node.textContent = message;
  timer = setTimeout(() => { node.textContent = ''; }, duration);
}
function status(text, error = '') {
  $('status').textContent = text;
  $('error').hidden = !error;
  $('error').textContent = error;
}
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function empty(parent, text) {
  const box = element(parent.tagName === 'UL' ? 'li' : 'div', undefined, 'empty');
  const img = element('img');
  img.src = './heart.svg';
  img.alt = '';
  box.append(img,element('span',text));
  parent.append(box);
}
function renderLog(parent, entries) {
  parent.replaceChildren();
  if (!entries.length) return empty(parent, '还没有进度变化');
  for (const entry of entries) {
    const li = element('li');
    const copy = element('div');
    const time = element('time', new Date(entry.at).toLocaleString('zh-CN',{
      year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
    }));
    time.dateTime = entry.at;
    if (entry.type === 'adjust') {
      li.append(element('b', (entry.delta > 0 ? '+' : '−') + Math.abs(entry.delta) + '%',entry.delta < 0 ? 'down':'up'));
      copy.append(element('strong',entry.from + '% → ' + entry.to + '%'));
      if (entry.reason) copy.append(element('small',entry.reason));
    } else if (entry.type === 'rename') {
      li.append(element('b','改名','neutral'));
      copy.append(element('strong',entry.from + ' → ' + entry.to));
    } else {
      li.append(element('b','奖励','neutral'));
      copy.append(element('strong',entry.description));
    }
    li.append(copy,time);
    parent.append(li);
  }
}
function gallery() {
  const parent = $('gallery');
  parent.replaceChildren();
  if (!state.rewards.length) return empty(parent,'还没有发布奖励');
  for (const reward of state.rewards) {
    const card = element('article');
    const photo = element('img');
    const button = element('button');
    photo.alt = reward.description;
    photo.loading = 'lazy';
    if (/^photos\/[0-9a-f-]{36}\.jpg$/.test(reward.image)) photo.src = raw + reward.image;
    button.append(photo);
    button.onclick = () => {
      $('full').src = photo.src;
      $('full').alt = reward.description;
      $('lightbox').showModal();
    };
    const time = element('time', reward.date.replaceAll('-','.'));
    time.dateTime = reward.date;
    card.append(button,time,element('p',reward.description));
    parent.append(card);
  }
}
function permissions() {
  $('changes').hidden = $('rename').hidden = $('addReward').hidden = !token || !state;
  $('login').hidden = !!token;
  $('panel').hidden = !token;
  for (const button of document.querySelectorAll('form button, #logout, #rename')) button.disabled = busy;
}
function display(next) {
  tracker.validate(next);
  if (JSON.stringify(next) !== JSON.stringify(state)) {
    state = next;
    $('name').textContent = state.name;
    $('value').textContent = state.percent;
    $('progress').setAttribute('aria-valuenow', state.percent);
    $('fill').style.width = state.percent + '%';
    $('fill').className = state.percent === 0 ? 'zero' : state.percent === 100 ? 'full' : '';
    $('total').textContent = state.history.length + ' 条';
    renderLog($('latest'), state.history.slice(0,3));
    renderLog($('log'), state.history);
    gallery();
  }
  status('已同步');
  permissions();
}
async function getJSON(url, options = {}) {
  const response = await fetch(url, {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),...options});
  if (!response.ok) {
    const error = Error(({401:'令牌无效或已过期，请重新登录。',403:'请检查仓库写入权限和 GitHub 请求限额。',404:'未找到共享数据或没有访问权限。',409:'数据已变化，请刷新后重试。',422:'未能提交，可能有其他更新，请刷新后再试。'})[response.status] || 'GitHub 暂时不可用，请稍后重试。');
    error.status = response.status;
    throw error;
  }
  return response.json();
}
async function github(path, method='GET', body, auth=token) {
  if (!auth) throw Error('请先登录管理后台。');
  return getJSON(path === '/user' ? 'https://api.github.com/user' : api + path, {
    method,headers:{Authorization:'Bearer ' + auth, Accept:'application/vnd.github+json','Content-Type':'application/json'},
    body: body ? JSON.stringify(body) : undefined
  });
}
async function readFile(ref, auth) {
  const file = await getJSON(api + '/contents/tracker.json?ref=' + ref, {
    headers:{Accept:'application/vnd.github.raw+json',...(auth ? {Authorization:'Bearer ' + auth} : {})}
  });
  return tracker.validate(file);
}
async function sync(manual=false) {
  if (polling || busy) return;
  polling = true;
  const ticket = generation;
  if (manual) status('同步中');
  try {
    let data;
    if (token || manual) {
      try { data = await readFile('data',token); } catch (error) { if (error.status === 401) throw error; }
    }
    if (!data) {
      try { data = await getJSON(raw + 'tracker.json?t=' + Math.floor(Date.now()/15000)); }
      catch { data = await readFile('data',token); }
    }
    if (ticket === generation) display(data);
  } catch (error) {
    if (ticket === generation) {
      if (error.status === 401) { token = ''; permissions(); }
      status('重试', error.status === 401 ? error.message : '同步失败，' + (state ? '暂时显示上一次的进度。' : '请检查网络并点击重试。'));
    }
  } finally { polling = false; }
}

// Pin the read, tree and commit to one parent. GitHub rejects a stale, non-fast-forward update.
async function publish(action, imageData) {
  const ref = await github('/git/ref/heads/data');
  const parent = ref.object.sha;
  const [before,commit] = await Promise.all([readFile(parent,token),github('/git/commits/' + parent)]);
  if (before.history.some(entry => entry.id === action.id)) return before;
  if (JSON.stringify(state) !== JSON.stringify(before)) {
    display(before);
    throw Error('其他设备已更新数据，请核对后再提交。');
  }
  const next = tracker.change(before,action);
  const tree = [{path:'tracker.json',mode:'100644',type:'blob',content:JSON.stringify(next,null,2)+'\n'}];
  if (imageData) {
    const blob = await github('/git/blobs','POST',{encoding:'base64',content:imageData});
    tree.push({path:action.image,mode:'100644',type:'blob',sha:blob.sha});
  }
  const updated = await github('/git/trees','POST',{base_tree:commit.tree.sha,tree});
  const result = await github('/git/commits','POST',{
    message:'Tracker: ' + action.type,tree:updated.sha,parents:[parent]
  });
  await github('/git/refs/heads/data','PATCH',{sha:result.sha,force:false});
  return next;
}

function message(error) {
  return error instanceof TypeError || error.name === 'TimeoutError' ? '连接中断，请先核对同步状态再重试。' : error.message;
}
async function run(operation) {
  if (busy) return;
  generation++;
  busy = true;
  permissions();
  status('处理中');
  try {
    await operation();
  } catch (error) {
    if (error.status === 401) token = '';
    status('刷新');
    notify(message(error),5500);
  } finally {
    busy = false;
    permissions();
  }
}
async function submit(data, done, photo) {
  await run(async () => {
    const signature = JSON.stringify([data,photo?.name,photo?.size,photo?.lastModified]);
    if (pending?.signature !== signature) pending = {signature,id:crypto.randomUUID(),at:new Date().toISOString()};
    const action = {...data,id:pending.id,at:pending.at};
    if (photo) action.image = 'photos/' + action.id + '.jpg';
    tracker.change(state,action);
    const imageData = photo ? await compress(photo) : null;
    const next = await publish(action,imageData);
    pending = null;
    display(next);
    done();
    notify('已发布');
  });
}
$('login').onsubmit = event => {
  event.preventDefault();
  const candidate = $('token').value.trim();
  $('token').value = '';
  run(async () => {
    if (!candidate.startsWith('github_pat_')) throw Error('请使用 GitHub 细粒度令牌。');
    const user = await github('/user','GET',null,candidate);
    if (user.id !== 248798205) throw Error('仅仓库所有者可以管理。');
    const data = await readFile('data',candidate);
    token = candidate;
    display(data);
    location.hash = 'home';
    notify('已进入管理模式');
  });
};
$('logout').onclick = () => {
  token = '';
  generation++;
  pending = null;
  resetUpload();
  $('reason').value = '';
  permissions();
  location.hash = 'home';
  notify('已退出管理');
};
$('rename').onclick = () => {
  $('newName').value = state.name;
  $('editor').showModal();
  $('newName').select();
};
$('cancel').onclick = () => $('editor').close();
$('nameForm').onsubmit = event => {
  event.preventDefault();
  submit({type:'rename',name:$('newName').value},() => $('editor').close());
};
$('step').oninput = () => {
  const label = $('step').value ? $('step').value + '%' : '';
  $('minus').textContent = '− ' + label;
  $('plusButton').textContent = '＋ ' + label;
};
$('changes').onsubmit = event => {
  event.preventDefault();
  if (!event.submitter) return;
  const delta = Number(event.submitter.value) * $('step').valueAsNumber;
  submit({type:'adjust',delta,reason:$('reason').value},() => { $('reason').value = ''; });
};
// Don't let the Enter key pick a direction implicitly.
$('changes').onkeydown = event => {
  if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
};
function resetUpload() {
  $('upload').reset();
  $('date').value = today();
  $('preview').hidden = true;
  $('preview').removeAttribute('src');
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
}
$('photo').onchange = () => {
  if (previewURL) URL.revokeObjectURL(previewURL);
  const [file] = $('photo').files;
  $('preview').hidden = true;
  if (!file) return;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    $('photo').value = '';
    return notify('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。');
  }
  $('preview').src = previewURL = URL.createObjectURL(file);
  $('preview').hidden = false;
};
async function compress(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const encoded = canvas.toDataURL('image/jpeg',0.86).split(',')[1];
    if (!encoded) throw Error();
    return encoded;
  } catch { throw Error('图片读取失败，请更换图片。'); }
  finally { URL.revokeObjectURL(url); }
}
$('upload').onsubmit = event => {
  event.preventDefault();
  submit({type:'reward',description:$('description').value,date:$('date').value},() => {
    resetUpload();
    location.hash = 'rewards';
  },$('photo').files[0]);
};
$('close').onclick = () => $('lightbox').close();
$('refresh').onclick = () => sync(true);
window.addEventListener('hashchange',route);
document.addEventListener('visibilitychange',() => { if (!document.hidden) sync(); });
window.addEventListener('online', () => sync());
window.addEventListener('pagehide', () => { token = ''; $('token').value = ''; permissions(); });
setInterval(() => { if (!document.hidden) sync(); },15000);
$('date').max = $('date').value = today();
permissions();
route();
sync();
