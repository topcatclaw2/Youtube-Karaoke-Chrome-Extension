// Shared helpers for YouTube search and queue handling.
(function (global) {
  const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id);
  function videoIdFromUrl(value) {
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol)) return null;
      const host = url.hostname.toLowerCase();
      let id = null;
      if (host === 'youtu.be') id = url.pathname.split('/')[1];
      else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
        if (url.pathname === '/watch') id = url.searchParams.get('v');
        else if (/^\/(shorts|live|embed)\//.test(url.pathname)) id = url.pathname.split('/')[2];
      }
      return validId(id) ? id : null;
    } catch { return null; }
  }
  function searchQuery(value) {
    const query = String(value || '').trim();
    return !query || videoIdFromUrl(query) || query.includes('伴奏') ? query : query + ' 伴奏';
  }
  function extractInitialData(html) {
    const marker = /(?:var\s+ytInitialData|window\["ytInitialData"\])\s*=\s*/g;
    const match = marker.exec(html);
    if (!match) throw new Error('YouTube 未回傳搜尋資料');
    const start = match.index + match[0].length;
    let depth = 0, quoted = false, escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) return JSON.parse(html.slice(start, i + 1));
    }
    throw new Error('YouTube 搜尋資料不完整');
  }
  function readText(value) {
    return value?.simpleText || value?.runs?.map(run => run.text || '').join('') || '';
  }
  function parseResults(data) {
    const results = [], seen = new Set();
    function visit(node) {
      if (!node || typeof node !== 'object' || results.length >= 30) return;
      if (node.videoRenderer) {
        const v = node.videoRenderer, id = v.videoId;
        if (validId(id) && !seen.has(id)) {
          const title = readText(v.title);
          if (title) {
            seen.add(id);
            results.push({ id, title, channel: readText(v.ownerText || v.shortBylineText), duration: readText(v.lengthText), thumbnail: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' });
          }
        }
        return;
      }
      for (const child of Object.values(node)) visit(child);
    }
    visit(data?.contents || data);
    return results;
  }
  function cleanQueue(value) {
    return Array.isArray(value) ? value.filter(item => item && validId(item.id) && typeof item.title === 'string').map(item => ({
      id: item.id, title: item.title.slice(0, 500), channel: String(item.channel || '').slice(0, 200),
      duration: String(item.duration || '').slice(0, 20), ...(item.played === true ? { played: true } : {}), thumbnail: 'https://i.ytimg.com/vi/' + item.id + '/mqdefault.jpg'
    })) : [];
  }
  function cleanPlaylist(value) {
    if (!value || !Array.isArray(value.queue) || value.queue.length > 5000) throw new Error('歌單格式無效或歌曲數量過多');
    const queue = cleanQueue(value.queue);
    if (queue.length !== value.queue.length) throw new Error('歌單含有無效歌曲');
    return { queue, mode: value.mode === 'retain' ? 'retain' : 'remove' };
  }
  global.KaraokeCore = { cleanPlaylist, validId, videoIdFromUrl, searchQuery, extractInitialData, parseResults, cleanQueue };
})(globalThis);
