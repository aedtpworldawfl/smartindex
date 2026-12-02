/* Cayla AI - app.js (chat UI). Voice is only a way to type: voice -> text -> ai.php -> text -> voice. */
(function () {
  'use strict';

  var C = window.CAYLA_CONFIG || {};
  var CLOCK_OFFSET = (C.serverEpochMs || Date.now()) - Date.now(); // real UTC from server, not device time

  /* Fast-lookup ID registry (also documented in about.html) */
  var IDS = {
    app: 'cayla-app', header: 'cayla-header', headerBrand: 'cayla-header-brand', themeToggle: 'cayla-theme-toggle',
    avatar: 'cayla-avatar', chat: 'cayla-chat', hero: 'cayla-hero', centerBrand: 'cayla-center-brand', greeting: 'cayla-greeting',
    messages: 'cayla-messages', composer: 'cayla-composer', input: 'cayla-input', mic: 'cayla-mic', send: 'cayla-send',
    count: 'cayla-count', footer: 'cayla-footer', nameGate: 'cayla-name-gate', nameForm: 'cayla-name-form', nameInput: 'cayla-name-input',
    settings: 'cayla-settings', settingsClose: 'cayla-settings-close', setNameInput: 'cayla-set-name-input', setNameSave: 'cayla-set-name-save',
    setAvatar: 'cayla-set-avatar', photoFile: 'cayla-photo-file', photoRemove: 'cayla-photo-remove', setClock: 'cayla-set-clock',
    setUtc: 'cayla-set-utc', setTheme: 'cayla-set-theme', setNotify: 'cayla-set-notify', setSound: 'cayla-set-sound', setSpeak: 'cayla-set-speak',
    configScript: 'cayla-config-script', appScript: 'cayla-app-script', themeBoot: 'cayla-theme-boot'
  };
  var K = { name: 'cayla.name', photo: 'cayla.photo', theme: 'cayla.theme', utc: 'cayla.showUtc', sound: 'cayla.sound', speak: 'cayla.speak', notify: 'cayla.notify', accent: 'cayla.accent' };

  function $(id) { return document.getElementById(id); }
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) {} }

  var state = {
    name: get(K.name, ''),
    photo: get(K.photo, ''),
    showUtc: get(K.utc, '1') === '1',
    sound: get(K.sound, '1') === '1',
    speak: get(K.speak, '1') === '1',
    notify: get(K.notify, '1') === '1',
    busy: false
  };

  /* ------------------------------------------------------------ helpers */
  function initial(name) {
    var ch = Array.from((name || '').trim())[0];
    return ch ? ch.toUpperCase() : '?';
  }
  function limitName(s) { return Array.from((s || '').trim()).slice(0, 30).join(''); }
  function openModal(el) { el.hidden = false; el.classList.add('open'); }
  function closeModal(el) { el.classList.remove('open'); el.hidden = true; }

  function fmtTime(ts) {
    var t = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(ts));
    return state.showUtc ? t + ' UTC' : t;
  }
  function nowUtc() { return Date.now() + CLOCK_OFFSET; }

  /* ------------------------------------------------------------ avatar / name */
  function paintAvatar(el) {
    el.textContent = '';
    if (state.photo) {
      var img = document.createElement('img');
      img.src = state.photo; img.alt = '';
      el.appendChild(img);
    } else {
      el.textContent = initial(state.name);
    }
  }
  function refreshIdentity() {
    paintAvatar($(IDS.avatar));
    paintAvatar($(IDS.setAvatar));
    document.querySelectorAll('.msg.you .mini-av').forEach(paintAvatar);
    $(IDS.greeting).textContent = state.name ? 'Hey ' + state.name + ' 👋' : '';
    $(IDS.setNameInput).value = state.name;
  }
  function setName(n) {
    n = limitName(n);
    if (!n) return false;
    state.name = n; put(K.name, n);
    refreshIdentity();
    return true;
  }

  /* ------------------------------------------------------------ theme */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    put(K.theme, t);
    document.querySelectorAll('#' + IDS.setTheme + ' button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-theme-pick') === t);
    });
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#0e1017' : '#2563eb');
  }
  /* temporary accent colour: browser only */
  function applyAccent(c) {
    var st = document.documentElement.style;
    if (!c || !/^#[0-9a-f]{6}$/i.test(c)) {
      st.removeProperty('--accent'); st.removeProperty('--accent-text'); drop(K.accent); c = '';
    } else {
      var n = parseInt(c.slice(1), 16), lum = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
      st.setProperty('--accent', c); st.setProperty('--accent-text', lum > 170 ? '#10131c' : '#ffffff'); put(K.accent, c);
    }
    document.querySelectorAll('#cayla-set-accent .swatch').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-accent').toLowerCase() === c.toLowerCase()); });
    if (c) { var cu = $('cayla-accent-custom'); if (cu) cu.value = c; }
  }
  function currentTheme() { return document.documentElement.getAttribute('data-theme') || 'light'; }

  /* ------------------------------------------------------------ messages */
  var LONG_CHARS = 400;
  function caylaAvatarNode() {
    var av = document.createElement('span');
    av.className = 'mini-av logo-av';
    var tpl = document.querySelector('#' + IDS.headerBrand + ' .logo-day, #' + IDS.headerBrand + ' .logo-night');
    var d = document.querySelector('#' + IDS.headerBrand + ' .logo-day');
    var n = document.querySelector('#' + IDS.headerBrand + ' .logo-night');
    if (d) av.appendChild(d.cloneNode());
    if (n) av.appendChild(n.cloneNode());
    if (!tpl) { av.className = 'mini-av'; av.textContent = 'C'; }
    return av;
  }

  function addMessage(role, text) {
    var wrap = document.createElement('div');
    wrap.className = 'msg ' + role;
    wrap.setAttribute('data-role', role);

    var bubble = document.createElement('div');
    bubble.className = 'bubble';
    var body = document.createElement('span');
    body.className = 'text';
    body.textContent = text;
    bubble.appendChild(body);

    if (text.length > LONG_CHARS || text.split('\n').length > 8) {
      body.classList.add('clamp');
      var more = document.createElement('button');
      more.type = 'button'; more.className = 'more'; more.textContent = 'Show more';
      more.addEventListener('click', function () {
        var open = body.classList.toggle('clamp');
        more.textContent = open ? 'Show more' : 'Show less';
      });
      bubble.appendChild(more);
    }

    var meta = document.createElement('div');
    meta.className = 'meta';
    var av;
    if (role === 'you') { av = document.createElement('span'); av.className = 'mini-av'; paintAvatar(av); }
    else { av = caylaAvatarNode(); }
    var who = document.createElement('span');
    who.textContent = role === 'you' ? 'You' : (C.sitename || 'Cayla');
    var tm = document.createElement('time');
    tm.setAttribute('data-ts', String(nowUtc()));
    tm.textContent = fmtTime(nowUtc());
    meta.appendChild(av); meta.appendChild(who); meta.appendChild(tm);

    wrap.appendChild(bubble); wrap.appendChild(meta);
    $(IDS.messages).appendChild(wrap);
    scrollDown();
    return wrap;
  }

  function addTyping() {
    var wrap = document.createElement('div');
    wrap.className = 'msg cayla'; wrap.id = 'cayla-typing';
    var b = document.createElement('div'); b.className = 'bubble';
    b.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    wrap.appendChild(b);
    $(IDS.messages).appendChild(wrap);
    scrollDown();
  }
  function removeTyping() { var t = $('cayla-typing'); if (t) t.remove(); }
  function scrollDown() { var c = $(IDS.chat); c.scrollTop = c.scrollHeight; }
  function refreshTimes() {
    document.querySelectorAll('time[data-ts]').forEach(function (t) { t.textContent = fmtTime(parseInt(t.getAttribute('data-ts'), 10)); });
    var clk = $(IDS.setClock); if (clk) clk.textContent = fmtTime(nowUtc());
  }

  /* ------------------------------------------------------------ sound / notify / speak */
  var audioCtx = null;
  function beep() {
    if (!state.sound) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      [660, 880].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * 0.12;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + 0.2);
      });
    } catch (e) {}
  }
  function askNotifyPermission() {
    try { if (state.notify && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  }
  function notifyReply(text) {
    beep();
    try {
      if (state.notify && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        var n = new Notification(C.sitename || 'Cayla', { body: text.slice(0, 120), icon: C.logo });
        n.onclick = function () { window.focus(); n.close(); };
      }
    } catch (e) {}
  }
  function speakText(text) {
    if (!state.speak || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text.slice(0, 600));
      u.lang = navigator.language || 'en-US';
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ------------------------------------------------------------ sending */
  function send(raw) {
    var text = (raw || '').trim();
    if (!text || state.busy || !state.name) return;
    state.busy = true;
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    addMessage('you', text);
    addTyping();

    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 30000);
    // ai.php only receives TEXT. First 1500 chars are sent so the URL stays within server limits.
    var url = C.aiUrl + '?chat=' + encodeURIComponent(text.slice(0, 1500));
    fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .then(function (a) { return a.trim() || 'Sorry, I have no answer right now.'; })
      .catch(function () { return 'Connection problem. Please try again.'; })
      .then(function (answer) {
        clearTimeout(timer);
        removeTyping();
        addMessage('cayla', answer);
        notifyReply(answer);
        speakText(answer);
        state.busy = false;
      });
  }

  /* ------------------------------------------------------------ input */
  var input;
  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 200) + 'px';
    var len = input.value.length, cnt = $(IDS.count);
    if (len >= 5000) { cnt.hidden = false; cnt.textContent = len + ' / ' + C.maxChars; } else { cnt.hidden = true; }
  }
  function submitInput() {
    var v = input.value;
    if (!v.trim()) return;
    input.value = ''; autoGrow();
    send(v);
  }
  var phList = ['Hi', 'Hey', 'Ask Cayla….'], phIdx = 0;
  function rotatePlaceholder() {
    if (document.activeElement === input && input.value) return;
    phIdx = (phIdx + 1) % phList.length;
    input.placeholder = phList[phIdx];
  }

  /* ------------------------------------------------------------ voice typing (voice is NOT a page) */
  function setupVoice() {
    var mic = $(IDS.mic);
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { mic.hidden = true; return; }
    var rec = null, on = false;
    mic.addEventListener('click', function () {
      if (on && rec) { rec.stop(); return; }
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
      rec = new SR();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onstart = function () { on = true; mic.classList.add('listening'); };
      rec.onend = function () { on = false; mic.classList.remove('listening'); };
      rec.onerror = function () { on = false; mic.classList.remove('listening'); };
      rec.onresult = function (e) {
        var t = e.results[0] && e.results[0][0] ? e.results[0][0].transcript : '';
        if (t) { input.value = t; autoGrow(); submitInput(); } // voice -> text -> same path as typing
      };
      try { rec.start(); } catch (err) {}
    });
  }

  /* ------------------------------------------------------------ settings */
  function setupSettings() {
    var modal = $(IDS.settings);
    $(IDS.avatar).addEventListener('click', function () { refreshIdentity(); refreshTimes(); openModal(modal); });
    $(IDS.settingsClose).addEventListener('click', function () { closeModal(modal); });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(modal); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(modal); });

    $(IDS.setNameSave).addEventListener('click', function () {
      if (!setName($(IDS.setNameInput).value)) { $(IDS.setNameInput).focus(); }
    });
    $(IDS.setNameInput).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $(IDS.setNameSave).click(); } });

    $(IDS.photoFile).addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f || !/^image\//.test(f.type)) return;
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = 160, cv = document.createElement('canvas'); cv.width = s; cv.height = s;
          var ctx = cv.getContext('2d'), m = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
          state.photo = cv.toDataURL('image/jpeg', 0.85);
          put(K.photo, state.photo); // browser only, never sent to the server
          refreshIdentity();
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(f);
      e.target.value = '';
    });
    $(IDS.photoRemove).addEventListener('click', function () { state.photo = ''; drop(K.photo); refreshIdentity(); });

    var utc = $(IDS.setUtc); utc.checked = state.showUtc;
    utc.addEventListener('change', function () { state.showUtc = utc.checked; put(K.utc, utc.checked ? '1' : '0'); refreshTimes(); });

    document.querySelectorAll('#' + IDS.setTheme + ' button').forEach(function (b) {
      b.addEventListener('click', function () { applyTheme(b.getAttribute('data-theme-pick')); });
    });
    document.querySelectorAll('#cayla-set-accent .swatch').forEach(function (b) {
      b.addEventListener('click', function () { applyAccent(b.getAttribute('data-accent')); });
    });
    $('cayla-accent-custom').addEventListener('input', function (e) { applyAccent(e.target.value); });
    $('cayla-accent-reset').addEventListener('click', function () { applyAccent(''); });
    applyAccent(get(K.accent, ''));
    $(IDS.themeToggle).addEventListener('click', function () { applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'); });

    [['setNotify', 'notify'], ['setSound', 'sound'], ['setSpeak', 'speak']].forEach(function (p) {
      var el = $(IDS[p[0]]); el.checked = state[p[1]];
      el.addEventListener('change', function () {
        state[p[1]] = el.checked; put(K[p[1]], el.checked ? '1' : '0');
        if (p[1] === 'notify') askNotifyPermission();
        if (p[1] === 'speak' && !el.checked) { try { window.speechSynthesis.cancel(); } catch (e) {} }
      });
    });
  }

  /* ------------------------------------------------------------ boot */
  function boot() {
    input = $(IDS.input);
    applyTheme(currentTheme());
    refreshIdentity();
    setupSettings();
    setupVoice();

    input.addEventListener('input', autoGrow);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submitInput(); }
    });
    $(IDS.send).addEventListener('click', submitInput);
    setInterval(rotatePlaceholder, 3500);
    setInterval(refreshTimes, 15000);
    refreshTimes();

    var gate = $(IDS.nameGate);
    if (!state.name) {
      openModal(gate);
      setTimeout(function () { $(IDS.nameInput).focus(); }, 50);
    }
    $(IDS.nameForm).addEventListener('submit', function (e) {
      e.preventDefault();
      if (setName($(IDS.nameInput).value)) {
        closeModal(gate);
        askNotifyPermission();
        input.focus();
      }
    });

    window.Cayla = { ids: IDS, storageKeys: K, config: C, state: state, send: send, utcNow: nowUtc };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
