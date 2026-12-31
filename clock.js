(() => {
  const panel = document.getElementById('clock');
  if (!panel) return;

  const find = selector => panel.querySelector(selector);
  const play = find('#play');
  const bell = find('#bell');
  const audio = find('#audio');
  const keys = [...panel.querySelectorAll('[data-adjust]')];
  const settings = { rounds: 12, work: 180, rest: 60 };
  const limits = { rounds: [1, 24, 1], work: [10, 600, 10], rest: [0, 300, 10] };
  const pair = n => String(n).padStart(2, '0');
  const time = n => Math.floor(n / 60) + ':' + pair(n % 60);
  const put = (node, value) => {
    if (node && node.textContent !== value) node.textContent = value;
  };

  let running = false;
  let elapsed = 0;
  let origin = 0;
  let lastSecond = -1;
  let tick;
  let lock;
  let waitingForLock = false;

  async function updateLock() {
    if (!navigator.wakeLock) return;
    if (!running || document.hidden) {
      if (lock) {
        lock.release().catch(() => {});
        lock = null;
      }
      return;
    }
    if (lock || waitingForLock) return;
    waitingForLock = true;
    try {
      const held = await navigator.wakeLock.request('screen');
      if (running && !document.hidden) {
        lock = held;
        held.addEventListener('release', () => { if (lock === held) lock = null; });
      } else {
        await held.release();
      }
    } catch { /* Low battery and browser policies may prevent a wake lock. */ }
    finally { waitingForLock = false; }
  }

  // The app's five cues, with the double and triple strikes mixed 320 ms apart.
  // Fetch the small files up front. Unlock the audio context only on a gesture.
  const Context = window.AudioContext || window.webkitAudioContext;
  const samples = {};
  const decoded = {};
  let context;
  let source;
  let ticket = 0;
  let ringing;
  let audible = !!Context;
  let message = '';
  let audioIssue = Context ? '' : 'Sound is unavailable in this browser.';

  function load(name) {
    return fetch('/assets/cues/' + name + '.mp3')
      .then(response => response.ok ? response.arrayBuffer() : null)
      .catch(() => null);
  }

  if (Context) {
    for (const name of ['round', 'rest', 'final', 'warning', 'corners']) {
      samples[name] = load(name);
    }
  }

  function clipFor(name) {
    // Share one decode even if two taps arrive while the file is loading.
    samples[name] ??= load(name);
    decoded[name] ??= samples[name]
      .then(bytes => bytes && context.decodeAudioData(bytes))
      .catch(() => null)
      .then(buffer => {
        if (!buffer) {
          delete samples[name];
          delete decoded[name];
        }
        return buffer;
      });
    return decoded[name];
  }

  function announce() {
    put(find('#cue-status'), [message, audioIssue].filter(Boolean).join(' '));
  }

  function soundControls() {
    const label = audible ? 'Sound on' : 'Sound off';
    audio.setAttribute('aria-pressed', String(audible));
    audio.setAttribute('aria-label', label);
    put(find('#audio [data-label]'), label);
    audio.disabled = !Context;
    bell.disabled = !audible;
    announce();
  }

  function silence() {
    ++ticket;
    if (source) {
      source.stop();
      source = null;
    }
    clearTimeout(ringing);
    delete bell.dataset.ringing;
  }

  function soundFailed() {
    audioIssue = 'Could not play a cue. Check your connection and try the bell.';
    announce();
  }

  function unlock() {
    if (!audible) return;
    try {
      context ??= new Context();
      if (context.state !== 'running') context.resume().catch(soundFailed);
    } catch {
      soundFailed();
    }
  }

  async function signal(name, manual = false) {
    if (!audible || document.hidden) return;
    // A test ring may never cut off an automatic signal.
    if (manual && (source || bell.dataset.ringing)) return;
    silence();
    const request = ticket;
    const due = performance.now();
    if (!context) return soundFailed();
    try {
      const clip = await clipFor(name);
      if (request !== ticket || document.hidden) return;
      if (!clip || context.state !== 'running' || performance.now() - due > (manual ? 1500 : 500)) {
        soundFailed();
        return;
      }
      const node = context.createBufferSource();
      node.buffer = clip;
      node.connect(context.destination);
      node.onended = () => {
        if (source === node) source = null;
        node.disconnect();
      };
      node.start();
      source = node;
      if (name !== 'warning' && name !== 'corners') {
        bell.dataset.ringing = name;
        ringing = setTimeout(() => { delete bell.dataset.ringing; }, 450);
      }
      audioIssue = '';
      announce();
    } catch {
      if (request === ticket) soundFailed();
    }
  }

  const total = () => settings.rounds * (settings.work + settings.rest) - settings.rest;
  const position = () => running ? (performance.now() - origin) / 1000 : elapsed;

  function cueAt(second) {
    const { work, rest } = settings;
    if (second === total()) return 'final';
    const within = second % (work + rest);
    if (within === 0) return 'round';
    if (within === work) return 'rest';
    if (within === work - 10) return 'warning';
    if (rest > 10 && within === work + rest - 10) return 'corners';
  }

  // All readings derive from the same monotonic start, never a count of ticks.
  function draw(skipCue = false, automatic = false) {
    clearTimeout(tick);
    const t = position();
    const { rounds, work, rest } = settings;
    const second = Math.min(Math.floor(t), total());
    const ready = !running && lastSecond < 0;
    const done = second === total();
    const index = Math.floor(second / (work + rest));
    const round = Math.min(index + 1, rounds);
    const within = second % (work + rest);
    const inRest = within >= work;
    const left = done ? 0 : work + (inRest ? rest : 0) - within;
    const phase = ready ? 'Ready' : done ? 'Finished' : inRest ? 'Rest' : 'Round';
    const active = !ready && !done;
    const warn = active && !inRest && work > 10 && left <= 10;
    const progress = done ? 1 : (t - index * (work + rest) - (inRest ? work : 0)) / (inRest ? rest : work);
    panel.style.setProperty('--progress', progress.toFixed(4));
    if (running && !done && !document.hidden) {
      tick = setTimeout(() => draw(false, true), Math.min(100, Math.ceil((second + 1 - t) * 1000)));
    }
    if (automatic && second === lastSecond) return;

    if (running && !skipCue && second !== lastSecond && t - second < 0.2) {
      const cue = cueAt(second);
      if (cue) signal(cue);
    }
    if (done && running) {
      elapsed = total();
      running = false;
      updateLock();
    }
    if (!ready) lastSecond = second;

    panel.dataset.running = String(running);
    panel.dataset.phase = done ? 'done' : phase.toLowerCase();
    panel.dataset.warning = String(warn);
    put(find('#remaining'), time(left));
    put(find('#phase'), phase);
    put(find('#current'), pair(round));
    put(find('#total'), pair(rounds));
    put(find('#rounds'), pair(rounds));
    put(find('#work'), time(work));
    put(find('#rest'), time(rest));
    const label = running ? 'Pause' : ready ? 'Start' : done ? 'Restart' : 'Resume';
    put(find('#play [data-label]'), label);
    play.setAttribute('aria-label', label + ' timer');
    for (const key of keys) {
      const { adjust, step } = key.dataset;
      const [min, max] = limits[adjust];
      key.disabled = active || settings[adjust] === (step === '1' ? max : min);
    }

    message = ready ? '' : done ? 'Workout finished.' :
      (running ? '' : 'Paused. ') + (inRest ? 'Rest after round ' : 'Round ') + round +
      ' of ' + rounds + '.' + (left <= 10 && (inRest ? rest : work) > 10 ? ' Final ten seconds.' : '');
    announce();
  }

  function reset() {
    silence();
    running = false;
    elapsed = 0;
    lastSecond = -1;
    updateLock();
    draw();
  }

  for (const key of keys) {
    key.addEventListener('click', () => {
      const { adjust, step } = key.dataset;
      const [min, max, increment] = limits[adjust];
      settings[adjust] = Math.min(max, Math.max(min, settings[adjust] + Number(step) * increment));
      reset();
    });
  }

  find('#reset').addEventListener('click', reset);
  play.addEventListener('click', () => {
    if (running) {
      elapsed = position();
      running = false;
      silence();
    } else {
      if (elapsed >= total()) {
        elapsed = 0;
        lastSecond = -1;
      }
      unlock();
      origin = performance.now() - elapsed * 1000;
      running = true;
    }
    draw();
    updateLock();
  });

  bell.addEventListener('click', () => {
    if (running) {
      const t = position();
      const second = Math.floor(t);
      if (second > lastSecond && cueAt(second)) return;
      if (cueAt(second + 1) && second + 1 - t < 0.65) return;
    }
    unlock();
    signal('round', true);
  });
  audio.addEventListener('click', () => {
    audible = !audible;
    audioIssue = '';
    if (audible) unlock();
    else silence();
    soundControls();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(tick);
      silence();
    } else {
      draw(true);
    }
    updateLock();
  });
  soundControls();
  draw();
})();
