const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
let listener;
const storage = {};
const chrome = {
  storage: { local: {
    get: async key => Object.fromEntries((Array.isArray(key) ? key : [key]).map(k => [k, storage[k]])),
    set: async data => Object.assign(storage, data)
  }},
  runtime: { onMessage: { addListener: fn => { listener = fn; } } },
  action: { onClicked: { addListener() {} }, setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  tabs: { onUpdated: { addListener() {} } }
};
const fixture = { contents: [{ videoRenderer: { videoId: 'aaaaaaaaaaa', title: { simpleText: '第一首' } } }] };
const sandbox = vm.createContext({ chrome, URL, fetch: async url => {
  if (url.startsWith('https://www.youtube.com/oembed?')) {
    if (url.includes('bbbbbbbbbbb')) return { ok: false };
    if (url.includes('ccccccccccc')) throw new Error('offline');
    return { ok: true, json: async () => ({ title: '晴天', author_name: '頻道' }) };
  }
  assert.ok(url.includes(encodeURIComponent('晴天 伴奏')));
  return { ok: true, text: async () => 'var ytInitialData = ' + JSON.stringify(fixture) + ';' };
}, importScripts: name => vm.runInContext(read(name), sandbox) });
vm.runInContext(read('background.js'), sandbox);
function send(message) {
  return new Promise((resolve, reject) => {
    const keep = listener(message, {}, response => response.ok ? resolve(response.result) : reject(Error(response.error)));
    assert.equal(keep, true);
  });
}
module.exports = (async () => {
  const results = await send({ type: 'search', query: '晴天' });
  assert.equal(results[0].title, '第一首');
  const preview = await send({ type: 'preview', url: 'https://youtu.be/aaaaaaaaaaa' });
  assert.equal(preview.id, 'aaaaaaaaaaa');
  assert.equal(preview.title, '晴天');
  assert.equal(preview.channel, '頻道');
  await assert.rejects(send({ type: 'preview', url: 'https://evil.example/' }), /有效/);
  await assert.rejects(send({ type: 'preview', url: 'https://youtu.be/bbbbbbbbbbb' }), /無法取得/);
  await assert.rejects(send({ type: 'preview', url: 'https://youtu.be/ccccccccccc' }), /連線/);
  const item = (id, title) => ({ id, title });
  const edit = (action, extra) => send({ type: 'queue', action, ...extra });
  await Promise.all([
    edit('add', { item: item('aaaaaaaaaaa', 'A') }),
    edit('add', { item: item('bbbbbbbbbbb', 'B') }),
    edit('insert', { item: item('ccccccccccc', 'C') })
  ]);
  assert.deepEqual(Array.from(storage.karaokeQueue, x => x.title), ['C', 'A', 'B']);
  await edit('move', { from: 2, to: 0 });
  assert.equal((await edit('next')).next.title, 'B');
  await edit('remove', { index: 0 });
  assert.deepEqual(Array.from(storage.karaokeQueue, x => x.title), ['A']);
  await assert.rejects(edit('add', { item: { id: 'bad', title: 'bad' } }));
  await edit('add', { item: item('bbbbbbbbbbb', 'B') });
  await edit('mode', { mode: 'retain' });
  const first = await edit('next', { currentId: 'aaaaaaaaaaa' });
  assert.equal(first.next.title, 'B');
  assert.equal(first.queue[0].played, true);
  const last = await edit('next', { currentId: 'bbbbbbbbbbb' });
  assert.equal(last.next, null);
  assert.ok(last.queue.every(x => x.played));
  await edit('save', { name: '週末' });
  await assert.rejects(edit('save', { name: '週末' }), /已存在/);
  await edit('unplay', { index: 0 });
  assert.ok(!storage.karaokeQueue[0].played);
  await edit('clearPlayed');
  assert.ok(storage.karaokeQueue.every(x => !x.played));
  await edit('load', { name: '週末' });
  assert.ok(storage.karaokeQueue.every(x => x.played));
  const saved = storage.karaokePlaylists[0];
  await edit('import', { playlist: saved, merge: true });
  assert.equal(storage.karaokeQueue.length, 4);
  await assert.rejects(edit('import', { playlist: { queue: [{ id: 'bad', title: 'bad' }] } }), /無效/);
  await assert.rejects(edit('load', { name: '不存在' }), /無效/);
  console.log('Background search and persistent queue tests passed.');
})();
