const defaults = { key: 0, speed: 1, volume: 100 };

async function updateBadge(tabId, videoId) {
  const data = videoId ? await chrome.storage.local.get('video:' + videoId) : {};
  const settings = videoId ? data['video:' + videoId] : null;
  const key = settings?.key ?? defaults.key;
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#087f76' }).catch(() => {});
  await chrome.action.setBadgeText({
    tabId, text: settings ? (key > 0 ? '+' + key : String(key)) : ''
  }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'badge' && sender.tab?.id != null) {
    updateBadge(sender.tab.id, message.videoId).catch(() => {});
  }
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id != null) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.url) return;
  let id = null;
  try {
    const url = new URL(change.url);
    if (url.hostname === 'www.youtube.com' && url.pathname === '/watch') id = url.searchParams.get('v');
  } catch {}
  updateBadge(tabId, id).catch(() => {});
});
