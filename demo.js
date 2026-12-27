(() => {
  const film = document.querySelector('#demo');
  const stage = film.querySelector('.player');
  const link = film.querySelector('.youtube-link');
  const sound = film.querySelector('.sound');
  const label = sound.querySelector('span');
  const vertical = matchMedia('(orientation: portrait) and (max-width: 64rem)').matches;
  const cut = vertical ? 'vertical' : 'wide';
  const id = vertical ? link.dataset.short.split('/').pop() : new URL(link.href).searchParams.get('v');

  // Keep the selected cut and its playhead when the phone rotates.
  film.classList.add(cut);
  if (vertical) link.href = link.dataset.short;

  let youtube, video, timeout, volumeCheck;
  let started = false;
  let triedMuted = false;
  let inView = false;
  let requested = false;
  let ready = false;

  function controls(action) {
    if (sound.dataset.action === action) return;
    sound.dataset.action = action;
    label.textContent = { start: 'Play', replay: 'Replay', mute: 'Mute', unmute: 'Sound on' }[action];
    sound.hidden = false;
  }

  function syncSound() {
    const muted = video ? video.muted || !video.volume : youtube.isMuted() || !youtube.getVolume();
    controls(muted ? 'unmute' : 'mute');
  }

  function playing() {
    if (!inView || document.hidden) {
      if (video) video.pause();
      else youtube.pauseVideo();
      stopped(false);
      return;
    }
    clearTimeout(timeout);
    started = true;
    syncSound();
    // The built-in YouTube volume control has no public volume-change event.
    if (!video && !volumeCheck) volumeCheck = setInterval(syncSound, 500);
  }

  function stopped(ended) {
    clearInterval(volumeCheck);
    volumeCheck = null;
    controls(ended ? 'replay' : 'start');
  }

  async function playLocal() {
    try {
      await video.play();
    } catch (error) {
      if (error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true;
        try { await video.play(); return; } catch { /* A tap is required. */ }
      }
      if (video.paused) stopped(false);
    }
  }

  // Use the original campaign export if embedding is unavailable. Download one cut only.
  function useLocal() {
    if (video || started) return;
    clearTimeout(timeout);
    video = document.createElement('video');
    if (youtube) youtube.destroy();
    video.playsInline = true;
    video.controls = true;
    video.poster = '/assets/round-' + cut + '.webp';
    video.src = '/assets/round-' + cut + '.mp4';
    video.setAttribute('aria-label', 'Our coach shadowboxing before and after BOXSHOW AI');
    video.addEventListener('playing', playing);
    video.addEventListener('volumechange', () => { if (!video.paused) syncSound(); });
    video.addEventListener('pause', () => stopped(video.ended));
    video.addEventListener('ended', () => stopped(true));
    video.addEventListener('error', () => { sound.hidden = true; });
    stage.replaceChildren(video);
    ready = true;
    if (inView && !document.hidden) playLocal();
    else controls('start');
  }

  function autoplayBlocked() {
    if (video || started) return;
    if (triedMuted) {
      clearTimeout(timeout);
      controls('start');
      return;
    }
    triedMuted = true;
    youtube.mute();
    youtube.playVideo();
  }

  function loadPlayer() {
    requested = true;
    timeout = setTimeout(useLocal, 6500);
    window.onYouTubeIframeAPIReady = () => {
      if (video) return;
      youtube = new YT.Player('youtube', {
        host: 'https://www.youtube-nocookie.com',
        videoId: id,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady() {
            if (video) return;
            ready = true;
            const iframe = youtube.getIframe();
            iframe.title = 'BOXSHOW AI shadowboxing demo on YouTube';
            iframe.dataset.ready = '';
            if (inView && !document.hidden) {
              // Request audible playback first. The browser decides whether to allow it.
              youtube.unMute();
              youtube.playVideo();
            } else {
              controls('start');
            }
          },
          onStateChange(event) {
            if (video) return;
            if (event.data === YT.PlayerState.PLAYING) playing();
            if (event.data === YT.PlayerState.ENDED) stopped(true);
            if (event.data === YT.PlayerState.PAUSED && started) stopped(false);
          },
          onAutoplayBlocked: autoplayBlocked,
          onError: useLocal
        }
      });
    };
    const api = document.createElement('script');
    api.src = 'https://www.youtube.com/iframe_api';
    api.onerror = useLocal;
    document.head.append(api);
  }

  sound.addEventListener('click', () => {
    const mute = sound.dataset.action === 'mute';
    if (video) {
      video.muted = mute;
      if (video.paused) playLocal();
    } else if (ready) {
      if (mute) youtube.mute();
      else {
        youtube.unMute();
        if (youtube.getPlayerState() !== YT.PlayerState.PLAYING) youtube.playVideo();
      }
    }
  });

  function visibilityChanged() {
    if (inView && !document.hidden) {
      if (!requested) loadPlayer();
    } else if (ready && !document.fullscreenElement) {
      if (video) video.pause();
      else youtube.pauseVideo();
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio > .5;
    visibilityChanged();
  }, { threshold: [0, .51] });
  observer.observe(stage);
  document.addEventListener('visibilitychange', visibilityChanged);
})();
