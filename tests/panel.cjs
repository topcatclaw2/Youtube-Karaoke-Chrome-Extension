const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const rootDir = path.resolve(__dirname, '..');
class Element {
  constructor() { this.dataset = {}; this.attrs = {}; this.children = []; this.style = {}; this.classList = { remove() {} }; this.listeners = {}; }
  attachShadow() { const map = new Map(); this.shadowRoot = { querySelector: id => { if (!map.has(id)) map.set(id, new Element()); return map.get(id); }, addEventListener() {} }; return this.shadowRoot; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  append(...nodes) { this.children.push(...nodes); for (const n of nodes) n.parentNode = this; }
  prepend(node) { this.append(node); node.isConnected = true; }
  replaceChildren(...nodes) { this.children = nodes; }
  getBoundingClientRect() { return { width: 350 }; }
  focus() {}
  remove() { this.isConnected = false; }
}
const secondary = new Element();
const video = new Element();
Object.assign(video, { currentTime: 10, duration: 100, paused: false, volume: 1, playbackRate: 1 });
let host;
const document = {
  title: '測試 - YouTube', documentElement: {}, body: new Element(),
  createElement: tag => { const el = new Element(); if (tag === 'div' && !host) host = el; return el; },
  querySelector: selector => selector.includes('secondary') ? secondary : selector.includes('video') ? video : null,
  addEventListener() {}
};
const chrome = {
  storage: { local: { get: async () => ({}) }, onChanged: { addListener() {} } },
  runtime: { sendMessage: async message => message.type === 'preview'
    ? { ok: true, result: { id: 'aaaaaaaaaaa', title: '測試歌曲', channel: '頻道' } }
    : { ok: true, result: [] }, onMessage: { addListener() {} } }
};
const sandbox = vm.createContext({ document, chrome, URL, location: { pathname: '/watch', href: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
  window: { addEventListener() {} }, MutationObserver: class { observe() {} }, setTimeout, clearTimeout });
for (const file of ['karaoke-core.js', 'content.js']) vm.runInContext(fs.readFileSync(path.join(rootDir, file), 'utf8'), sandbox);
const $ = id => host.shadowRoot.querySelector('#' + id);
assert.equal($('searchContent').hidden, undefined);
$('searchToggle').onclick();
assert.equal($('searchContent').hidden, false);
$('searchToggle').onclick();
assert.equal($('searchContent').hidden, true);
$('audioTab').onclick();
assert.equal($('songPane').hidden, true);
assert.equal($('audioPane').hidden, false);
$('songTab').onclick();
assert.equal($('songPane').hidden, false);
video.listeners.timeupdate();
video.listeners.pause();
video.listeners.play();
module.exports = (async () => {
  $('savePlaylist').onclick();
  assert.equal($('playlistDialog').hidden, false);
  assert.equal($('dialogTitle').textContent, '儲存歌單');
  $('dialogCancel').onclick();
  assert.equal($('playlistDialog').hidden, true);
  $('importPlaylist').onclick();
  assert.equal($('dialogTitle').textContent, '匯入歌單');
  $('dialogCancel').onclick();
  $('voiceButton').onclick();
  assert.equal($('voiceError').hidden, false);
  assert.match($('voiceErrorText').textContent, /不支援/);
  let session;
  sandbox.window.webkitSpeechRecognition = class {
    constructor() { session = this; }
    start() { this.started = true; }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
  };
  $('voiceRetry').onclick();
  assert.equal(session.lang, 'zh-TW');
  assert.equal(session.started, true);
  assert.equal($('voiceState').hidden, false);
  session.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: '張學友 吻別' }], { isFinal: true })] });
  assert.equal($('query').value, '張學友 吻別');
  assert.equal($('voiceState').hidden, true);
  $('voiceButton').onclick();
  session.onerror({ error: 'not-allowed' });
  assert.match($('voiceErrorText').textContent, /麥克風權限/);
  $('voiceRetry').onclick();
  const activeSession = session;
  $('audioTab').onclick();
  assert.equal(activeSession.aborted, true);
  assert.equal($('voiceState').hidden, true);
  $('songTab').onclick();
  for (const id of ['query', 'videoUrl']) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      for (const key of [' ', 'Enter', 'Process']) {
        let stopped = false, prevented = false;
        $(id).listeners[type]({
          key,
          stopPropagation() { stopped = true; },
          preventDefault() { prevented = true; }
        });
        assert.equal(stopped, true);
        assert.equal(prevented, false);
      }
    }
  }
  $('urlToggle').onclick();
  assert.equal($('urlContent').hidden, false);
  assert.equal($('urlToggle').attrs['aria-expanded'], 'true');
  assert.equal($('urlChevron').textContent, '⌃');
  const submit = () => $('urlForm').onsubmit({ preventDefault() {} });
  $('videoUrl').value = 'https://example.com/';
  await submit();
  assert.match($('urlMessage').textContent, /有效/);
  assert.equal($('urlPreview').hidden, true);
  $('videoUrl').value = 'https://youtu.be/aaaaaaaaaaa';
  $('videoUrl').oninput();
  await submit();
  assert.equal($('urlPreview').hidden, false);
  assert.equal($('urlPreview').children.length, 1);
  $('urlToggle').onclick();
  assert.equal($('urlContent').hidden, true);
  assert.equal($('urlToggle').attrs['aria-expanded'], 'false');
  assert.equal($('videoUrl').value, 'https://youtu.be/aaaaaaaaaaa');
  $('urlToggle').onclick();
  assert.equal($('urlContent').hidden, false);
  assert.equal($('urlPreview').children.length, 1);
  assert.equal($('urlPreview').hidden, false);
  $('videoUrl').oninput();
  assert.equal($('urlPreview').hidden, true);
  await new Promise(resolve => setTimeout(resolve, 0));
})();
