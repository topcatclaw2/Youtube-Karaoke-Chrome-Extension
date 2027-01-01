importScripts('karaoke-core.js');
const defaults = { key: 0, speed: 1, volume: 100 };

async function updateBadge(tabId, videoId) {
  const data = videoId ? await chrome.storage.local.get('video:' + videoId) : {};
  const settings = videoId ? data['video:' + videoId] : null;
  const key = settings?.key ?? defaults.key;
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#087f76' }).catch(() => {});
  await chrome.action.setBadgeText({ tabId, text: settings ? (key > 0 ? '+' + key : String(key)) : '' }).catch(() => {});
}

async function previewYouTube(input) {
  const id = KaraokeCore.videoIdFromUrl(String(input || '').trim());
  if (!id) throw new Error('請輸入有效的 YouTube 影片網址');
  let response;
  try {
    response = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  } catch {
    throw new Error('無法連線至 YouTube，請稍後再試');
  }
  if (!response.ok) throw new Error('無法取得影片預覽，影片可能不存在或無法公開存取');
  let info;
  try { info = await response.json(); }
  catch { throw new Error('YouTube 未回傳有效的影片資料'); }
  if (typeof info.title !== 'string' || !info.title.trim()) throw new Error('YouTube 未回傳有效的影片資料');
  return { id, title: info.title, channel: typeof info.author_name === 'string' ? info.author_name : '', duration: '', thumbnail: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' };
}

async function searchYouTube(input) {
  const query = KaraokeCore.searchQuery(input).slice(0, 300);
  if (!query) return [];
  const id = KaraokeCore.videoIdFromUrl(query);
  if (id) {
    let title = 'YouTube 影片 ' + id, channel = '';
    try {
      const response = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      if (response.ok) {
        const info = await response.json();
        title = info.title || title;
        channel = info.author_name || '';
      }
    } catch {}
    return [{ id, title, channel, duration: '', thumbnail: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' }];
  }
  const response = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&hl=zh-TW', { credentials: 'omit' });
  if (!response.ok) throw new Error('YouTube 搜尋失敗（' + response.status + '）');
  return KaraokeCore.parseResults(KaraokeCore.extractInitialData(await response.text()));
}

// Serialize queue edits in the service worker to avoid overlapping writes.
let queueWrites = Promise.resolve();
function editQueue(message) {
  const operation = queueWrites.catch(() => {}).then(async () => {
    const data = await chrome.storage.local.get(['karaokeQueue', 'karaokeMode', 'karaokePlaylists']);
    let queue = KaraokeCore.cleanQueue(data.karaokeQueue);
    let mode = data.karaokeMode === 'retain' ? 'retain' : 'remove';
    let playlists = Array.isArray(data.karaokePlaylists) ? data.karaokePlaylists : [];
    let next = null;
    if (message.action === 'add' || message.action === 'insert') {
      const [item] = KaraokeCore.cleanQueue([message.item]);
      if (!item) throw new Error('無效歌曲');
      if (message.action === 'insert') queue.unshift(item); else queue.push(item);
    } else if (message.action === 'remove') {
      if (Number.isInteger(message.index) && message.index >= 0 && message.index < queue.length) queue.splice(message.index, 1);
    } else if (message.action === 'move') {
      if ([message.from, message.to].every(n => Number.isInteger(n) && n >= 0 && n < queue.length)) {
        const [item] = queue.splice(message.from, 1); queue.splice(message.to, 0, item);
      }
    } else if (message.action === 'next') {
      if (mode === 'retain') {
        const current = queue.find(item => item.id === message.currentId && !item.played);
        if (current) current.played = true;
        next = queue.find(item => !item.played) || null;
      } else next = queue.shift() || null;
    } else if (message.action === 'mode') {
      mode = message.mode === 'retain' ? 'retain' : 'remove';
    } else if (message.action === 'unplay') {
      if (Number.isInteger(message.index) && queue[message.index]) delete queue[message.index].played;
    } else if (message.action === 'clearPlayed') {
      queue.forEach(item => delete item.played);
    } else if (message.action === 'save') {
      const name = String(message.name || '').trim().slice(0, 80);
      if (!name) throw new Error('請輸入歌單名稱');
      if (playlists.some(p => p.name === name) && !message.overwrite) throw new Error('此名稱已存在，請確認覆蓋');
      const entry = { name, queue: KaraokeCore.cleanQueue(queue), mode, updatedAt: Date.now() };
      playlists = [...playlists.filter(p => p.name !== name), entry];
    } else if (message.action === 'load' || message.action === 'import') {
      const source = message.action === 'load' ? playlists.find(p => p.name === message.name) : message.playlist;
      const incoming = KaraokeCore.cleanPlaylist(source);
      queue = message.merge ? [...queue, ...incoming.queue] : incoming.queue;
      if (!message.merge) mode = incoming.mode;
    } else if (message.action === 'list') {
      return { queue, mode, playlists };
    } else throw new Error('未知歌單操作');
    await chrome.storage.local.set({ karaokeQueue: queue, karaokeMode: mode, karaokePlaylists: playlists });
    return { queue, mode, playlists, next };
  });
  queueWrites = operation;
  return operation;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === 'badge' && sender.tab?.id != null) {
    updateBadge(sender.tab.id, message.videoId).catch(() => {});
  } else if (message.type === 'search' || message.type === 'preview' || message.type === 'queue') {
    const task = message.type === 'preview' ? previewYouTube(message.url) : message.type === 'search' ? searchYouTube(String(message.query || '')) : editQueue(message);
    task.then(result => respond({ ok: true, result }), error => respond({ ok: false, error: error.message || '操作失敗' }));
    return true;
  }
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id != null) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.url) return;
  updateBadge(tabId, KaraokeCore.videoIdFromUrl(change.url)).catch(() => {});
});
