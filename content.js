(() => {
  if (window.__karaokeConsoleLoaded) return;
  window.__karaokeConsoleLoaded = true;
  const defaults = { key: 0, speed: 1, volume: 100 };
  let settings = { ...defaults }, videoId = null, video = null, collapsed = false;
  let host, root, context, workletReady, currentGraph;
  let revision = 0, pending = Promise.resolve();
  const graphs = new WeakMap();
  const getId = () => location.pathname === '/watch' ? new URL(location.href).searchParams.get('v') : null;
  const signed = n => n > 0 ? '+' + n : String(n);

  function mount() {
    if (host?.isConnected) return;
    host = document.createElement('div');
    host.id = 'karaoke-console';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display:block; width:100%; max-width:402px; margin:0 0 16px; color:#e5e9f0; font:14px/1.45 system-ui, sans-serif; color-scheme:dark; }
        :host([hidden]) { display:none !important; }
        * { box-sizing:border-box; }
        .panel { background:#1b232b; border:1px solid #35434a; border-radius:14px; overflow:hidden; box-shadow:0 4px 16px #0002; }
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
      </style>
      <div class="panel">
        <button class="head" id="collapse" aria-expanded="true">
          <span class="note">♪</span><span><span class="title">伴奏控制台</span><br><span class="status" id="status">尚未設定</span><span class="summary" id="summary" hidden></span></span>
          <span class="chevron" id="chevron">⌃</span>
        </button>
        <div class="body" id="body">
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
      </div>`;
    root.querySelector('#collapse').onclick = () => { collapsed = !collapsed; render(); };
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
    videoId = id;
    settings = { ...defaults };
    if (!id) {
      if (host) host.remove();
      host = null; root = null; video = null;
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
        video.addEventListener('loadedmetadata', () => { if (video === found) applyAudio(); });
        video.addEventListener('play', () => { if (video === found) applyAudio(); });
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
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('pointerdown', () => {
    if (context?.state === 'suspended') context.resume().catch(() => {});
  }, true);
  chrome.runtime.onMessage.addListener(message => {
    if (message.type === 'toggle' && host) {
      host.hidden = !host.hidden;
      if (!host.hidden) { collapsed = false; render(); }
    }
  });
  refresh();
})();
