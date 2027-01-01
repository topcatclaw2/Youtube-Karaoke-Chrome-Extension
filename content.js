(() => {
  if (window.__karaokeConsoleLoaded) return;
  window.__karaokeConsoleLoaded = true;
  const defaults = { key: 0, speed: 1, volume: 100 };
  let settings = { ...defaults }, videoId = null, video = null, collapsed = false;
  let host, root, context, workletReady, currentGraph;
  let playbackUpdate = () => {}, advanceQueue = () => {};
  let stopVoiceInput = () => {};
  let revision = 0, pending = Promise.resolve();
  const graphs = new WeakMap();
  const getId = () => location.pathname === '/watch' ? new URL(location.href).searchParams.get('v') : null;
  const signed = n => n > 0 ? '+' + n : String(n);

  function mount() {
    if (host?.isConnected) return;
    if (root) stopVoiceInput();
    host = document.createElement('div');
    host.id = 'karaoke-console';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display:block; width:100%; max-width:402px; margin:0 0 16px; color:#e5e9f0; font:14px/1.45 system-ui, sans-serif; color-scheme:dark; }
        :host([hidden]) { display:none !important; }
        * { box-sizing:border-box; }
        .panel { position:relative; background:#1b232b; border:1px solid #35434a; border-radius:14px; overflow:hidden; box-shadow:0 4px 16px #0002; }
        button { font:inherit; color:inherit; cursor:pointer; border:1px solid #39464e; border-radius:8px; background:#262f38; padding:5px 10px; }
        button:hover { background:#34434b; }
        button:focus-visible,input:focus-visible { outline:2px solid #2dd4bf; outline-offset:2px; }
        .head { display:flex; align-items:center; gap:10px; width:100%; border:0; border-radius:0; text-align:left; padding:14px; background:#222b34; }
        .note { color:#2dd4bf; background:#17423f; border-radius:9px; padding:7px 11px; font-size:21px; }
        .title { font-size:17px; font-weight:700; }
        .status,.hint,.limits { color:#aabbbd; font-size:12px; }
        .status::before { content:'●'; color:#2dd4bf; margin-right:5px; }
        .chevron { margin-left:auto; font-size:18px; }
        .body { padding:0 14px 14px; }
        section { padding:15px 0; border-bottom:1px solid #354149; }
        .row { display:flex; align-items:center; gap:7px; }
        .label { font-weight:650; }
        .value { color:#46e0cc; font-weight:700; font-variant-numeric:tabular-nums; }
        .reset { margin-left:auto; font-size:12px; background:transparent; padding:3px 8px; }
        .pitch { display:flex; align-items:center; justify-content:space-between; margin-top:10px; padding:6px; border:1px solid #354149; border-radius:10px; }
        .pitch .value { font-size:27px; }
        .step { min-width:30px; min-height:30px; padding:2px 7px; font-weight:700; }
        .pitch .step { min-width:38px; min-height:38px; font-size:20px; }
        .shortcut { display:block; margin:7px 0 0 auto; font-size:12px; }
        .slider { margin-top:12px; }
        input[type=range] { flex:1; min-width:30px; width:100%; accent-color:#2dd4bf; cursor:pointer; }
        .limits { display:flex; justify-content:space-between; margin-top:5px; }
        .warning { color:#ffb75c; font-size:12px; margin-top:5px; }
        .all { width:100%; margin-top:14px; padding:8px; font-weight:650; }
        .hint { text-align:center; margin-top:8px; }
        .summary { color:#46e0cc; font-size:13px; }
        .floating { position:fixed; right:12px; top:75px; width:300px; max-width:calc(100vw - 24px); z-index:2147483000; }

        [hidden] { display:none !important; }
        .tabs { display:flex; padding:4px; gap:4px; background:#11191e; border:1px solid #354149; border-radius:10px; margin:12px 0; }
        .tabs button { flex:1; border:0; background:transparent; padding:7px; font-weight:650; }
        .tabs button[aria-selected=true] { background:#2dd4bf; color:#07322f; }
        .searchBox,.playing { border:1px solid #354149; border-radius:10px; margin:10px 0; overflow:hidden; }
        .searchHeader { width:100%; display:flex; justify-content:space-between; align-items:center; border:0; border-radius:0; padding:10px; font-weight:650; background:#222b34; }
        #searchContent { padding:10px; }
        .searchForm { display:flex; gap:6px; }
        .searchForm input { flex:1; min-width:0; background:#11191e; color:inherit; border:1px solid #39464e; border-radius:8px; padding:8px; font:inherit; }
        .searchForm button,.primary { color:#51e5d0; background:#17423f; border-color:#28635d; }
        .searchForm .mic { flex:none; width:34px; height:34px; padding:7px; border-radius:50%; display:grid; place-items:center; }
        .mic svg { width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; }
        .mic[aria-pressed=true] { background:#2dd4bf; color:#07322f; }
        .voiceState { display:flex; align-items:center; gap:8px; margin-top:8px; padding:9px; border:1px solid #28635d; border-radius:9px; background:#222d34; }
        .voiceState .value { display:block; }
        .voiceState button { margin-left:auto; }
        .wave { display:flex; align-items:center; gap:3px; height:22px; color:#2dd4bf; }
        .wave i { width:3px; height:12px; border-radius:3px; background:currentColor; animation:voiceWave .8s ease-in-out infinite alternate; }
        .wave i:nth-child(2) { animation-delay:.2s; height:20px; }
        .wave i:nth-child(3) { animation-delay:.4s; }
        @keyframes voiceWave { from { transform:scaleY(.45); } to { transform:scaleY(1); } }
        @media (prefers-reduced-motion:reduce) { .wave i { animation:none; } }
        .voiceError { color:#ffb4ab; text-align:left; margin-top:8px; font-size:12px; }
        .voiceError button { margin-left:5px; font-size:12px; }
        .urlBox { margin:10px 0; border:1px solid #354149; border-radius:10px; overflow:hidden; }
        #urlContent { padding:10px; }
        .urlForm { display:flex; gap:6px; }
        .urlForm input { flex:1; min-width:0; background:#11191e; color:inherit; border:1px solid #39464e; border-radius:8px; padding:8px; font:inherit; }
        .urlForm button { color:#51e5d0; background:#17423f; border-color:#28635d; }
        .urlBox .hint { margin-top:6px; text-align:left; }
        .urlBox .error { color:#ffb4ab; }
        .urlPreview { margin-top:8px; padding:6px; background:#202930; border-radius:8px; }
        button:disabled { opacity:.55; cursor:default; }
        .results { max-height:290px; overflow:auto; }
        .result,.queueItem { display:flex; gap:8px; align-items:center; padding:8px 4px; border-bottom:1px solid #354149; }
        .thumb { width:66px; aspect-ratio:16/9; object-fit:cover; border-radius:5px; flex:none; background:#11191e; }
        .itemInfo { min-width:0; flex:1; }
        .itemTitle { font-weight:650; overflow-wrap:anywhere; }
        .meta { color:#aabbbd; font-size:12px; overflow-wrap:anywhere; }
        .actions { display:flex; gap:5px; margin-top:5px; flex-wrap:wrap; }
        .actions button,.queueItem button { font-size:12px; padding:3px 7px; }
        .playing { padding:10px; background:#202930; border-color:#28635d; }
        .statusTime { margin-left:auto; color:#aabbbd; font-size:12px; }
        .playTitle { margin:5px 0; font-weight:650; overflow-wrap:anywhere; }
        progress { width:100%; height:6px; accent-color:#2dd4bf; display:block; margin:7px 0 10px; }
        .queueHead { font-weight:700; margin:14px 0 5px; }
        .queueList { max-height:50vh; overflow:auto; }
        .queueItem .thumb { width:48px; }
        .queueItem .handle { cursor:grab; color:#aabbbd; }
        .queueItem .remove { margin-left:auto; }
        .playlistTools { display:flex; flex-wrap:wrap; gap:6px; margin:8px 0; }
        .playlistTools button,.playlistOptions button { font-size:12px; }
        .playlistOptions { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0; }
        select,.dialogInput { font:inherit; color:inherit; background:#11191e; border:1px solid #39464e; border-radius:7px; padding:6px; min-width:0; }
        .played { opacity:.72; }
        .played .itemTitle { text-decoration:line-through; }
        .dialogOverlay { position:absolute; inset:0; z-index:10; display:grid; justify-items:center; align-items:start; background:#0008; padding:24px 12px; }
        .dialogCard { background:#202930; border:1px solid #39464e; border-radius:14px; padding:18px; width:min(360px,100%); max-height:85vh; overflow:auto; box-shadow:0 10px 36px #0008; }
        .dialogCard h2 { margin:0 0 12px; font-size:18px; }
        .dialogCard label { display:block; margin:8px 0; }
        .dialogInput { width:100%; }
        .dialogActions { display:flex; justify-content:flex-end; gap:8px; margin-top:14px; }
        .dialogCard .error { color:#ffb4ab; font-size:12px; }
        .dialogCard input[type=radio] { accent-color:#2dd4bf; }
        #resultsTitle { margin:8px 0 2px; }
        #songNotice { text-align:left; }
      </style>
      <div class="panel">
        <button class="head" id="collapse" aria-expanded="true">
          <span class="note">♪</span><span><span class="title">伴奏控制台</span><br><span class="status" id="status">尚未設定</span><span class="summary" id="summary" hidden></span></span>
          <span class="chevron" id="chevron">⌃</span>
        </button>
        <div class="body" id="body">
          <div class="tabs" role="tablist" aria-label="控制台分頁">
            <button id="songTab" role="tab" aria-controls="songPane" aria-selected="true">點歌</button>
            <button id="audioTab" role="tab" aria-controls="audioPane" aria-selected="false">音控</button>
          </div>
          <div id="songPane" role="tabpanel" aria-labelledby="songTab">
            <div class="searchBox">
              <button class="searchHeader" id="searchToggle" aria-expanded="false" aria-controls="searchContent"><span>⌕　搜尋歌曲</span><span id="searchChevron">⌄</span></button>
              <div id="searchContent" hidden>
                <form id="searchForm" class="searchForm">
                  <input id="query" type="search" placeholder="搜尋歌名或歌手" aria-label="搜尋歌曲">
                  <button id="voiceButton" class="mic" type="button" aria-label="語音搜尋" aria-pressed="false" title="語音搜尋">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>
                  </button>
                  <button type="submit">搜尋</button>
                </form>
                <div id="voiceState" class="voiceState" hidden>
                  <span class="wave" aria-hidden="true"><i></i><i></i><i></i></span>
                  <span><span class="value" role="status">聆聽中</span><span class="meta">請說出歌曲或歌手</span></span>
                  <button id="voiceStop" type="button">停止</button>
                </div>
                <div id="voiceError" class="voiceError" role="status" hidden>
                  <span id="voiceErrorText"></span><button id="voiceRetry" type="button">再試一次</button>
                </div>
                <div id="searchMessage" class="hint" role="status"></div>
                <div id="resultsTitle" class="label" hidden></div>
                <div id="results" class="results"></div>
              </div>
            </div>
              <div class="urlBox">
                <button class="searchHeader" id="urlToggle" aria-expanded="false" aria-controls="urlContent"><span>🔗　貼上 YouTube 網址</span><span id="urlChevron" aria-hidden="true">⌄</span></button>
                <div id="urlContent" hidden>
                <form id="urlForm" class="urlForm">
                  <input id="videoUrl" type="text" inputmode="url" placeholder="貼上影片網址" aria-label="YouTube 影片網址" aria-describedby="urlHint urlMessage">
                  <button id="previewButton" type="submit">取得預覽</button>
                </form>
                <div id="urlHint" class="hint">貼上網址後按「取得預覽」或 Enter</div>
                <div id="urlMessage" class="hint" role="status" aria-live="polite"></div>
                <div id="urlPreview" class="urlPreview" hidden></div>
                </div>
              </div>
            <div class="playing">
              <div class="row"><span class="value">● 播放中</span><span id="playTime" class="statusTime"></span></div>
              <div class="playTitle" id="playTitle">目前影片</div>
              <progress id="playProgress" max="1" value="0"></progress>
              <div class="row"><button id="playPause">暫停</button><button id="skip">切歌</button></div>
            </div>
            <div class="queueHead">點歌歌單 <span id="queueCount"></span></div>
            <div class="playlistTools">
              <button id="savePlaylist">儲存歌單</button><button id="loadPlaylist">載入歌單</button>
              <button id="importPlaylist">匯入</button><button id="exportPlaylist">匯出</button>
            </div>
            <div class="playlistOptions">
              <label for="playedMode" class="meta">唱過後</label>
              <select id="playedMode"><option value="remove">移除歌曲</option><option value="retain">保留並標記</option></select>
              <button id="clearPlayed" hidden>清除唱過紀錄</button>
            </div>
            <div id="queueList" class="queueList"></div>
            <div id="songNotice" class="hint" role="status"></div>
            <div id="playlistDialog" class="dialogOverlay" hidden>
              <div class="dialogCard" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
                <h2 id="dialogTitle"></h2><div id="dialogContent"></div>
                <div id="dialogError" class="error" role="status"></div>
                <div class="dialogActions"><button id="dialogCancel">取消</button><button id="dialogConfirm" class="primary">確認</button></div>
              </div>
            </div>
          </div>
          <div id="audioPane" role="tabpanel" aria-labelledby="audioTab" hidden>

          <section>
            <div class="row"><span class="label">音高 Key</span><button class="reset" data-reset="key">還原</button></div>
            <div class="pitch"><button class="step" data-step="key:-1" aria-label="降低一個半音">−</button><span class="value" id="keyValue">0</span><button class="step" data-step="key:1" aria-label="升高一個半音">+</button></div>
            <button class="shortcut" data-reset="key">原調 0</button>
          </section>
          <section>
            <div class="row"><span class="label">播放速度</span><span class="value" id="speedValue"></span><button class="reset" data-reset="speed">還原</button></div>
            <div class="row slider"><button class="step" data-step="speed:-0.05" aria-label="降低速度">−</button><input id="speed" type="range" min="0.5" max="2" step="0.05" aria-label="播放速度"><button class="step" data-step="speed:0.05" aria-label="提高速度">+</button></div>
            <div class="limits"><span>0.5×–2.0×</span><span>步進 0.05×</span></div>
          </section>
          <section>
            <div class="row"><span class="label">音量</span><span class="value" id="volumeValue"></span><button class="reset" data-reset="volume">還原</button></div>
            <div class="row slider"><button class="step" data-step="volume:-5" aria-label="降低音量">−</button><input id="volume" type="range" min="0" max="200" step="5" aria-label="音量"><button class="step" data-step="volume:5" aria-label="提高音量">+</button></div>
            <div class="limits"><span>0–200%</span><span>步進 5%</span></div>
            <div class="warning" id="warning" hidden>超過 100% 可能失真</div>
          </section>
          <button class="all" data-reset="all">全部還原</button>
          <div class="hint">切換影片時自動載入設定</div>
          </div>
        </div>
      </div>`;

    let activeTab = 'song', searchOpen = false, queue = [], queueMode = 'remove', searchRevision = 0, advancing = false;
    const $ = id => root.querySelector('#' + id);
    let recognition = null;
    function voiceError(message) {
      $('voiceErrorText').textContent = message;
      $('voiceError').hidden = false;
    }
    function voiceIdle() {
      $('voiceState').hidden = true;
      $('voiceButton').setAttribute('aria-pressed', 'false');
      $('voiceButton').setAttribute('aria-label', '語音搜尋');
    }
    stopVoiceInput = () => {
      const session = recognition;
      recognition = null;
      if (session) { try { session.abort(); } catch {} }
      voiceIdle();
      $('voiceError').hidden = true;
    };
    function startVoice() {
      if (recognition) return;
      $('voiceError').hidden = true;
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) {
        voiceError('此瀏覽器不支援語音辨識，請手動輸入歌名。');
        return;
      }
      let session;
      try {
        session = new Recognition();
        recognition = session;
        session.lang = 'zh-TW';
        session.continuous = false;
        session.interimResults = false;
        session.onresult = event => {
          if (recognition !== session) return;
          const parts = [];
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) parts.push(event.results[i][0].transcript);
          }
          const text = parts.join(' ').trim();
          if (!text) return;
          $('query').value = text;
          recognition = null;
          voiceIdle();
          try { session.stop(); } catch {}
          $('query').focus();
        };
        session.onerror = event => {
          if (recognition !== session) return;
          recognition = null;
          voiceIdle();
          const messages = {
            'not-allowed': '請在 Chrome 網站設定中允許麥克風權限。',
            'service-not-allowed': '語音辨識服務無法使用，請檢查 Chrome 的麥克風與服務設定。',
            'audio-capture': '找不到可用的麥克風，請檢查裝置。',
            'network': '語音辨識連線失敗，請檢查網路。',
            'no-speech': '沒有偵測到語音，請再試一次。'
          };
          if (event.error !== 'aborted') voiceError(messages[event.error] || '無法辨識語音。');
        };
        session.onend = () => {
          if (recognition === session) { recognition = null; voiceIdle(); }
        };
        $('voiceState').hidden = false;
        $('voiceButton').setAttribute('aria-pressed', 'true');
        $('voiceButton').setAttribute('aria-label', '停止語音搜尋');
        session.start();
      } catch {
        recognition = null;
        voiceIdle();
        voiceError('無法啟動語音辨識，請檢查麥克風權限。');
      }
    }
    $('voiceButton').onclick = () => recognition ? stopVoiceInput() : startVoice();
    $('voiceStop').onclick = () => {
      if (recognition) { try { recognition.stop(); } catch { stopVoiceInput(); } }
    };
    $('voiceRetry').onclick = startVoice;
    $('query').addEventListener('input', () => { $('voiceError').hidden = true; });
    // Keep YouTube's player shortcuts from receiving typing events.
    // Preserve the default action for spaces, IME input and form submission.
    for (const id of ['query', 'videoUrl']) {
      for (const type of ['keydown', 'keypress', 'keyup']) {
        $(id).addEventListener(type, event => event.stopPropagation());
      }
    }
    const request = async message => {
      const response = await chrome.runtime.sendMessage(message);
      if (!response?.ok) throw new Error(response?.error || '操作失敗');
      return response.result;
    };
    const notice = message => { if (root) $('songNotice').textContent = message; };
    function selectTab(tab) {
      if (tab !== 'song') stopVoiceInput();
      activeTab = tab;
      $('songPane').hidden = tab !== 'song';
      $('audioPane').hidden = tab !== 'audio';
      $('songTab').setAttribute('aria-selected', String(tab === 'song'));
      $('audioTab').setAttribute('aria-selected', String(tab === 'audio'));
    }
    $('songTab').onclick = () => selectTab('song');
    $('audioTab').onclick = () => selectTab('audio');
    $('searchToggle').onclick = () => {
      searchOpen = !searchOpen;
      if (!searchOpen) stopVoiceInput();
      $('searchContent').hidden = !searchOpen;
      $('searchToggle').setAttribute('aria-expanded', String(searchOpen));
      $('searchChevron').textContent = searchOpen ? '⌃' : '⌄';
      if (searchOpen) $('query').focus();
    };
    let urlOpen = false;
    $('urlToggle').onclick = () => {
      urlOpen = !urlOpen;
      $('urlContent').hidden = !urlOpen;
      $('urlToggle').setAttribute('aria-expanded', String(urlOpen));
      $('urlChevron').textContent = urlOpen ? '⌃' : '⌄';
      if (urlOpen) $('videoUrl').focus();
    };
    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    }
    function actionButton(text, fn, className = '') {
      const button = element('button', className, text);
      button.type = 'button';
      button.onclick = fn;
      return button;
    }
    function thumbnail(item) {
      const img = element('img', 'thumb');
      img.alt = '';
      img.loading = 'lazy';
      img.src = 'https://i.ytimg.com/vi/' + item.id + '/mqdefault.jpg';
      return img;
    }
    async function queueAction(action, extra = {}) {
      try {
        const result = await request({ type: 'queue', action, ...extra });
        queue = result.queue;
        queueMode = result.mode || queueMode;
        renderQueue();
        renderPlayback();
        return result;
      } catch (error) { notice(error.message); return null; }
    }
    function songRow(item, messageId) {
        const row = element('div', 'result');
        const info = element('div', 'itemInfo');
        info.append(element('div', 'itemTitle', item.title));
        info.append(element('div', 'meta', [item.channel, item.duration].filter(Boolean).join(' · ')));
        const actions = element('div', 'actions');
        for (const [label, action] of [['＋點歌', 'add'], ['插播', 'insert']]) {
          actions.append(actionButton(label, async () => {
            if (await queueAction(action, { item })) {
              $(messageId).textContent = action === 'add' ? '已加入歌單' : '已插播為下一首';
              notice(action === 'add' ? '已加入歌單' : '已插播為下一首');
            }
          }, action === 'add' ? 'primary' : ''));
        }
        info.append(actions);
        row.append(thumbnail(item), info);
        return row;
    }
    function showResults(items) {
      $('results').replaceChildren();
      $('resultsTitle').hidden = !items.length;
      $('resultsTitle').textContent = '搜尋結果 · ' + items.length + ' 筆';
      for (const item of items) $('results').append(songRow(item, 'searchMessage'));
    }
    let previewRevision = 0;
    function clearPreview() {
      $('urlPreview').replaceChildren();
      $('urlPreview').hidden = true;
      $('urlMessage').textContent = '';
      $('urlMessage').className = 'hint';
      $('videoUrl').setAttribute('aria-invalid', 'false');
      $('previewButton').disabled = false;
    }
    function previewError(message) {
      $('urlMessage').textContent = message;
      $('urlMessage').className = 'hint error';
      $('videoUrl').setAttribute('aria-invalid', 'true');
    }
    $('videoUrl').oninput = () => { ++previewRevision; clearPreview(); };
    $('urlForm').onsubmit = async event => {
      event.preventDefault();
      const token = ++previewRevision;
      const url = $('videoUrl').value.trim();
      clearPreview();
      if (!KaraokeCore.videoIdFromUrl(url)) {
        previewError('請輸入有效的 YouTube 影片網址');
        return;
      }
      $('urlMessage').textContent = '取得預覽中…';
      $('previewButton').disabled = true;
      try {
        const item = await request({ type: 'preview', url });
        if (token !== previewRevision || !root) return;
        $('urlPreview').append(songRow(item, 'urlMessage'));
        $('urlPreview').hidden = false;
        $('urlMessage').textContent = '';
      } catch (error) {
        if (token === previewRevision && root) previewError(error.message);
      } finally {
        if (token === previewRevision && root) $('previewButton').disabled = false;
      }
    };
    $('searchForm').onsubmit = async event => {
      event.preventDefault();
      const query = $('query').value.trim();
      if (!query) return;
      const token = ++searchRevision;
      $('searchMessage').textContent = '搜尋中…';
      showResults([]);
      try {
        const items = await request({ type: 'search', query });
        if (token !== searchRevision || !root) return;
        showResults(items);
        $('searchMessage').textContent = items.length ? '' : '找不到結果，請換個關鍵字。';
      } catch (error) {
        if (token === searchRevision && root) $('searchMessage').textContent = error.message;
      }
    };
    let dragIndex = null;
    function renderQueue() {
      if (!root) return;
      $('queueCount').textContent = '· ' + queue.length + ' 首';
      $('playedMode').value = queueMode;
      $('clearPlayed').hidden = queueMode !== 'retain';
      $('clearPlayed').disabled = !queue.some(item => item.played);
      const list = $('queueList');
      list.replaceChildren();
      if (!queue.length) { list.append(element('div', 'meta', '歌單目前沒有歌曲')); return; }
      queue.forEach((item, index) => {
        const row = element('div', 'queueItem' + (item.played ? ' played' : ''));
        row.draggable = true;
        row.ondragstart = event => { dragIndex = index; event.dataTransfer.setData('text/plain', String(index)); };
        row.ondragover = event => event.preventDefault();
        row.ondrop = event => {
          event.preventDefault();
          if (dragIndex != null && dragIndex !== index) queueAction('move', { from: dragIndex, to: index });
          dragIndex = null;
        };
        row.ondragend = () => { dragIndex = null; };
        row.append(element('span', 'handle', '⠿'), thumbnail(item));
        const info = element('div', 'itemInfo');
        info.append(element('div', 'itemTitle', (index + 1) + '. ' + item.title));
        if (item.played) info.append(element('div', 'meta', '已唱過'));
        row.append(info);
        if (item.played) row.append(actionButton('重唱', () => queueAction('unplay', { index })));
        const remove = actionButton('×', () => queueAction('remove', { index }), 'remove');
        remove.setAttribute('aria-label', '移除 ' + item.title);
        row.append(remove);
        list.append(row);
      });
    }
    function formatTime(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
      return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
    }
    function renderPlayback() {
      if (!root) return;
      const title = document.querySelector('ytd-watch-metadata h1')?.textContent?.trim() || document.title.replace(/ - YouTube$/, '');
      $('playTitle').textContent = title || '目前影片';
      $('playTime').textContent = formatTime(video?.currentTime) + ' / ' + formatTime(video?.duration);
      $('playProgress').value = video?.duration > 0 ? video.currentTime / video.duration : 0;
      $('playPause').textContent = video && !video.paused ? '暫停' : '播放';
      $('playPause').disabled = !video;
      $('skip').disabled = !queue.length || advancing || (queueMode === 'retain' && !queue.some(item => !item.played));
    }
    async function advance() {
      if (advancing || !queue.length) return;
      advancing = true;
      renderPlayback();
      const result = await queueAction('next', { currentId: getId() });
      if (result?.next) {
        location.assign('https://www.youtube.com/watch?v=' + encodeURIComponent(result.next.id));
      } else { advancing = false; renderPlayback(); }
    }
    $('skip').onclick = advance;
    $('playPause').onclick = () => {
      if (!video) return;
      if (video.paused) video.play().catch(() => notice('無法自動播放，請點擊影片播放'));
      else video.pause();
    };
    $('playedMode').onchange = () => queueAction('mode', { mode: $('playedMode').value });
    $('clearPlayed').onclick = () => queueAction('clearPlayed');
    let dialogHandler = null, dialogReturnFocus = null;
    function closeDialog() {
      $('playlistDialog').hidden = true;
      dialogHandler = null;
      dialogReturnFocus?.focus?.();
      dialogReturnFocus = null;
    }
    function openDialog(title, trigger, confirmText, setup) {
      dialogReturnFocus = trigger;
      $('dialogTitle').textContent = title;
      $('dialogContent').replaceChildren();
      $('dialogError').textContent = '';
      $('dialogConfirm').textContent = confirmText;
      $('dialogConfirm').disabled = false;
      dialogHandler = setup($('dialogContent'));
      $('playlistDialog').hidden = false;
      $('playlistDialog').scrollIntoView?.({ block: 'nearest' });
      $('dialogCancel').focus();
    }
    $('dialogCancel').onclick = closeDialog;
    $('dialogConfirm').onclick = async () => {
      if (!dialogHandler) return;
      $('dialogConfirm').disabled = true;
      $('dialogError').textContent = '';
      try { if (await dialogHandler()) closeDialog(); }
      catch (error) { $('dialogError').textContent = error.message; }
      finally { $('dialogConfirm').disabled = false; }
    };
    root.addEventListener('keydown', event => {
      if (!$('playlistDialog').hidden) {
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); closeDialog(); }
      }
    });
    const listPlaylists = () => request({ type: 'queue', action: 'list' });
    function addModeOptions(container) {
      const group = element('div', 'playlistOptions');
      const select = element('select');
      for (const [value, label] of [['replace', '取代目前歌單'], ['merge', '合併至目前歌單']]) {
        const option = element('option', '', label);
        option.value = value;
        select.append(option);
      }
      select.setAttribute('aria-label', '載入方式');
      group.append(select);
      container.append(group);
      return () => select.value === 'merge';
    }
    $('savePlaylist').onclick = () => openDialog('儲存歌單', $('savePlaylist'), '儲存', container => {
      const input = element('input', 'dialogInput');
      input.placeholder = '輸入歌單名稱';
      input.maxLength = 80;
      input.setAttribute('aria-label', '歌單名稱');
      container.append(input);
      let overwriteName = null;
      return async () => {
        const name = input.value.trim();
        if (!name) throw new Error('請輸入歌單名稱');
        try { await request({ type: 'queue', action: 'save', name, overwrite: overwriteName === name }); }
        catch (error) {
          if (error.message.includes('已存在')) {
            overwriteName = name;
            $('dialogError').textContent = '同名歌單已存在，再按一次儲存以覆蓋。';
            return false;
          }
          throw error;
        }
        notice('已儲存歌單：' + name);
        return true;
      };
    });
    $('loadPlaylist').onclick = async () => {
      try {
        const { playlists } = await listPlaylists();
        openDialog('載入歌單', $('loadPlaylist'), '載入', container => {
          if (!playlists.length) { container.append(element('div', 'meta', '尚無已儲存歌單')); return async () => { throw new Error('請先儲存歌單'); }; }
          const select = element('select', 'dialogInput');
          select.setAttribute('aria-label', '已儲存歌單');
          for (const p of playlists) {
            const date = Number.isFinite(p.updatedAt) ? new Date(p.updatedAt).toLocaleDateString('zh-TW') : '';
            const option = element('option', '', [p.name, p.queue.length + ' 首', date].filter(Boolean).join(' · '));
            option.value = p.name;
            select.append(option);
          }
          container.append(select);
          const merge = addModeOptions(container);
          return async () => {
            await queueAction('load', { name: select.value, merge: merge() }).then(result => { if (!result) throw new Error('載入失敗'); });
            notice('已載入歌單');
            return true;
          };
        });
      } catch (error) { notice(error.message); }
    };
    $('importPlaylist').onclick = () => openDialog('匯入歌單', $('importPlaylist'), '匯入', container => {
      const input = element('input', 'dialogInput');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.setAttribute('aria-label', '選擇歌單 JSON 檔案');
      container.append(input);
      const merge = addModeOptions(container);
      return async () => {
        const file = input.files?.[0];
        if (!file) throw new Error('請選擇歌單檔案');
        if (file.size > 5000000) throw new Error('歌單檔案過大');
        let playlist;
        try { playlist = JSON.parse(await file.text()); } catch { throw new Error('JSON 檔案格式無效'); }
        if (playlist?.format !== 'karaoke-playlist' || playlist.version !== 1) throw new Error('不支援的歌單檔案格式');
        KaraokeCore.cleanPlaylist(playlist);
        const result = await queueAction('import', { playlist, merge: merge() });
        if (!result) throw new Error('匯入失敗');
        notice('已匯入歌單');
        return true;
      };
    });
    $('exportPlaylist').onclick = async () => {
      try {
        const { queue: songs, mode } = await listPlaylists();
        const data = { format: 'karaoke-playlist', version: 1, mode, queue: songs };
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = '點歌歌單-' + new Date().toISOString().slice(0, 10) + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        notice('已匯出歌單');
      } catch (error) { notice(error.message); }
    };
    chrome.storage.local.get(['karaokeQueue', 'karaokeMode']).then(data => {
      queue = KaraokeCore.cleanQueue(data.karaokeQueue);
      queueMode = data.karaokeMode === 'retain' ? 'retain' : 'remove';
      if (root) { renderQueue(); renderPlayback(); }
    }).catch(() => notice('讀取歌單失敗'));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.karaokeMode) {
        queueMode = changes.karaokeMode.newValue === 'retain' ? 'retain' : 'remove';
        if (root) { renderQueue(); renderPlayback(); }
      }
      if (area === 'local' && changes.karaokeQueue) {
        queue = KaraokeCore.cleanQueue(changes.karaokeQueue.newValue);
        if (root) { renderQueue(); renderPlayback(); }
      }
    });
    playbackUpdate = renderPlayback;
    advanceQueue = advance;
    renderQueue();
    renderPlayback();
    root.querySelector('#collapse').onclick = () => { collapsed = !collapsed; if (collapsed) stopVoiceInput(); render(); };
    root.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.dataset.reset) {
        const field = button.dataset.reset;
        if (field === 'all') settings = { ...defaults };
        else settings[field] = defaults[field];
        changed();
      }
      if (button.dataset.step) {
        const [field, amount] = button.dataset.step.split(':');
        setValue(field, settings[field] + Number(amount));
      }
    });
    for (const field of ['speed', 'volume']) {
      root.querySelector('#' + field).oninput = e => setValue(field, Number(e.target.value));
    }
    attach();
    render();
  }

  function attach() {
    const secondary = document.querySelector('ytd-watch-flexy #secondary');
    if (secondary && secondary.getBoundingClientRect().width > 200) {
      host.style.cssText = '';
      host.classList.remove('floating');
      if (host.parentNode !== secondary) secondary.prepend(host);
    } else {
      if (!host.isConnected) document.body.append(host);
      host.style.cssText = 'position:fixed;right:12px;top:75px;width:300px;max-width:calc(100vw - 24px);z-index:2147483000;';
    }
  }
  function render() {
    if (!root) return;
    const el = id => root.querySelector('#' + id);
    el('keyValue').textContent = signed(settings.key) + ' Key';
    el('speedValue').textContent = settings.speed.toFixed(2).replace(/0$/, '') + '×';
    el('volumeValue').textContent = settings.volume + '%';
    el('speed').value = settings.speed;
    el('volume').value = settings.volume;
    el('warning').hidden = settings.volume <= 100;
    el('body').hidden = collapsed;
    el('collapse').setAttribute('aria-expanded', String(!collapsed));
    el('chevron').textContent = collapsed ? '⌄' : '⌃';
    el('status').hidden = collapsed;
    el('summary').hidden = !collapsed;
    el('summary').textContent = 'Key ' + signed(settings.key) + '｜' + settings.speed + '×｜' + settings.volume + '%';
  }
  function setValue(field, value) {
    const limits = { key: [-12, 12, 1], speed: [0.5, 2, 0.05], volume: [0, 200, 5] };
    const [min, max, step] = limits[field];
    settings[field] = Number(Math.min(max, Math.max(min, Math.round(value / step) * step)).toFixed(2));
    changed();
  }
  function changed() {
    render();
    applyAudio();
    if (!videoId) return;
    const id = videoId, snapshot = { ...settings };
    pending = pending.catch(() => {}).then(() => chrome.storage.local.set({ ['video:' + id]: snapshot }))
      .then(() => {
        if (id === videoId && root) root.querySelector('#status').textContent = '已儲存此影片設定';
        chrome.runtime.sendMessage({ type: 'badge', videoId: id }).catch(() => {});
      }).catch(() => {
        if (id === videoId && root) root.querySelector('#status').textContent = '儲存失敗';
      });
  }

  function getGraph(element) {
    if (graphs.has(element)) return graphs.get(element);
    context ||= new AudioContext();
    const source = context.createMediaElementSource(element);
    const gain = context.createGain();
    source.connect(gain);
    gain.connect(context.destination);
    const graph = { source, gain, pitch: null };
    graphs.set(element, graph);
    workletReady ||= context.audioWorklet.addModule(chrome.runtime.getURL('pitch-worklet.js'));
    workletReady.then(() => {
      const pitch = new AudioWorkletNode(context, 'karaoke-pitch', { outputChannelCount: [2] });
      pitch.onprocessorerror = () => {
        source.disconnect();
        source.connect(gain);
        graph.pitch = null;
        if (root) root.querySelector('#status').textContent = '音高處理失敗';
      };
      source.disconnect();
      source.connect(pitch);
      pitch.connect(gain);
      graph.pitch = pitch;
      if (element === video) applyAudio();
    }).catch(() => {
      if (root) root.querySelector('#status').textContent = '音高處理無法啟用';
    });
    return graph;
  }
  function applyAudio() {
    if (!video) return;
    try {
      video.preservesPitch = true;
      video.playbackRate = settings.speed;
      video.volume = Math.min(1, settings.volume / 100);
      if (settings.key !== 0 || settings.volume > 100 || graphs.has(video)) {
        currentGraph = getGraph(video);
        if (currentGraph.pitch) currentGraph.pitch.parameters.get('semitones').setValueAtTime(settings.key, context.currentTime);
        currentGraph.gain.gain.setTargetAtTime(Math.max(1, settings.volume / 100), context.currentTime, 0.02);
        if (context.state === 'suspended') context.resume().catch(() => {});
      }
    } catch {
      if (root) root.querySelector('#status').textContent = '音訊處理無法啟用';
    }
  }
  async function navigate() {
    const id = getId();
    if (id === videoId) return;
    const token = ++revision;
    stopVoiceInput();
    videoId = id;
    settings = { ...defaults };
    if (!id) {
      stopVoiceInput();
      if (host) host.remove();
      host = null; root = null; video = null;
      stopVoiceInput = () => {};
      chrome.runtime.sendMessage({ type: 'badge', videoId: null }).catch(() => {});
      return;
    }
    mount();
    root.querySelector('#status').textContent = '尚未設定';
    render();
    const data = await chrome.storage.local.get('video:' + id);
    if (token !== revision) return;
    if (data['video:' + id]) {
      settings = { ...defaults, ...data['video:' + id] };
      root.querySelector('#status').textContent = '已儲存此影片設定';
    }
    render();
    findVideo();
    applyAudio();
    chrome.runtime.sendMessage({ type: 'badge', videoId: id }).catch(() => {});
  }
  function findVideo() {
    const found = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (found !== video) {
      video = found;
      if (video) {
        video.addEventListener('timeupdate', () => { if (video === found && root) playbackUpdate(); });
        video.addEventListener('pause', () => { if (video === found && root) playbackUpdate(); });
        video.addEventListener('ended', () => { if (video === found && !document.querySelector('.ad-showing')) advanceQueue(); });
        video.addEventListener('loadedmetadata', () => { if (video === found) applyAudio(); });
        video.addEventListener('play', () => { if (video === found) { applyAudio(); if (root) playbackUpdate(); } });
      }
      applyAudio();
    }
  }
  function refresh() {
    navigate().catch(() => {});
    if (getId()) {
      mount();
      attach();
      findVideo();
    }
  }
  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 150); };
  document.addEventListener('yt-navigate-finish', schedule);
  window.addEventListener('popstate', schedule);
  window.addEventListener('pagehide', () => stopVoiceInput());
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('pointerdown', () => {
    if (context?.state === 'suspended') context.resume().catch(() => {});
  }, true);
  chrome.runtime.onMessage.addListener(message => {
    if (message.type === 'toggle' && host) {
      host.hidden = !host.hidden;
      if (host.hidden) stopVoiceInput();
      if (!host.hidden) { collapsed = false; render(); }
    }
  });
  refresh();
})();
