(() => {
  const button = document.querySelector('.glove');
  const part = name => button.querySelector('.' + name);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mascot = part('mascot'), band = part('band'), stripe = part('stripe'), face = part('face');
  const left = part('left'), right = part('right'), eyes = part('eyes');
  const blush = part('blush'), shine = part('shine'), mouth = part('mouth');
  const smile = part('smile'), oh = part('oh');
  const impact = part('impact'), sparks = part('sparks'), hearts = part('hearts');

  // Each eye has the same four cubic segments so its outline can change continuously.
  const fierce = [-74,-52, -22,-32,24,-14,74,5, 65,39,37,64,6,64,
                  -17,64,-39,50,-53,29, -69,6,-78,-22,-74,-52];
  const happy = [-72,15, -44,-66,42,-66,72,15, 77,34,57,42,45,25,
                 15,-16,-15,-16,-45,25, -56,42,-78,34,-72,15];
  const round = [-54,0, -54,-90,54,-90,54,0, 54,39,32,68,0,68,
                 -16,68,-31,61,-41,46, -50,34,-54,17,-54,0];
  function eyePath(shape, amount) {
    const points = fierce.map((v,i) => Math.round(v + (shape[i] - v) * amount));
    return 'M' + points.slice(0,2).join(' ') + 'C' + points.slice(2).join(' ') + 'Z';
  }

  // Time in ms, x, y, angle, width, height, wrist rotation.
  const rest = t => [t, 0, 0, 0, 1, 1, 0];
  const moves = {
    wink: [rest(0), [190, -26, 42, -8, 1.06, .9, 9],
      [480, 24, -86, 14, .97, 1.04, -14], [730, 16, -52, 8, 1, 1, -6],
      [1050, 22, -60, 11, 1, 1, -8], rest(1470)],
    jab: [rest(0), [270, -73, 55, -16, .94, .85, 13],
      [405, 63, -105, 8, 1.27, 1.23, -12], [485, 52, -93, 6, 1.22, 1.2, -9],
      [710, -32, 17, -8, .94, .95, 13], [980, 8, -64, 6, 1.03, 1.05, -9],
      [1230, 1, -12, -2, 1, .98, 4], rest(1560)],
    peek: [rest(0), [310, -82, -19, -17, 1, 1, 16], [700, -75, -12, -15, 1, 1, 12],
      [990, 75, -35, 17, 1, 1, -14], [1370, 73, -28, 13, 1, 1, -12], rest(1780)],
    love: [rest(0), [210, 12, 49, 4, 1.1, .83, -5], [510, -10, -116, -12, .94, 1.1, 12],
      [820, 0, 27, 2, 1.08, .9, -4], [1090, 5, -68, 12, .97, 1.06, -10],
      [1380, 0, 8, 0, 1.03, .96, 3], rest(1700)]
  };

  const ease = t => .5 - .5 * Math.cos(Math.PI * Math.max(0, Math.min(t, 1)));
  function pose(frames, t) {
    const next = frames.findIndex(frame => frame[0] > t);
    if (next <= 0) return rest(0);
    const a = frames[next-1], b = frames[next];
    const p = ease((t-a[0]) / (b[0]-a[0]));
    return a.map((v,i) => v + (b[i]-v) * p);
  }
  function update(el, attribute, value) {
    if (el.getAttribute(attribute) !== String(value)) el.setAttribute(attribute, value);
  }
  const opacity = (el, n) => update(el, 'opacity', n);
  const transform = (el, value) => update(el, 'transform', value);
  const pivot = (x,y,r,sx,sy=sx) =>
    `translate(${x} ${y}) rotate(${r}) scale(${sx} ${sy}) translate(${-x} ${-y})`;

  let lookX = 0, lookY = 0, gazeX = 0, gazeY = 0;
  function draw(move, t, clock) {
    const pulse = (start, peak, hold, end) =>
      ease((t-start)/(peak-start)) * ease((end-t)/(end-hold));
    const still = reduced.matches;
    const [_,x,y,angle,sx,sy,wrist] = still ? rest(0) : pose(moves[move], t);
    const bob = still ? 0 : Math.sin(clock / 414);
    const sway = still ? 0 : Math.sin(clock / 626);
    transform(mascot, `translate(${x + 13*sway} ${y - 31*bob}) ` +
      pivot(512,510,angle + 4*sway,sx,sy));
    // Flex the cuff while keeping both seams attached to the fist.
    const bend = wrist - 4*bob;
    const dx = -2.8*bend;
    band.setAttribute('d', `M201 646 Q204 651 199 663 L${170+dx*.25} 732
      Q${135+dx} 823 ${203+dx} ${868-2*bend}
      C${252+dx} ${898-1.6*bend} ${339+dx} 933 ${412+dx} 942
      Q${528+dx} ${959+bend} ${563+dx} ${887+1.4*bend}
      L${607+dx*.35} ${792+bend} Q646 738 665 735 L646 600 L270 549 Z`);
    transform(stripe, pivot(415,650,bend*.55,1));

    const isPeek = move === 'peek';
    const wink = move === 'wink' ? pulse(240,400,1080,1290) : 0;
    const joy = move === 'love' ? pulse(120,350,1280,1550) :
      move === 'jab' ? pulse(740,895,1260,1450) : 0;
    const surprise = isPeek ? pulse(100,240,1310,1540) : 0;
    const blink = pulse(10,85,100,180) + pulse(2210,2285,2300,2390);
    gazeX += (lookX - gazeX) * .13;
    gazeY += (lookY - gazeY) * .13;
    transform(face, `translate(${654 + x*.32 + gazeX} ${405 + y*.17 + gazeY})`);
    transform(eyes, `scale(1 ${1 - .93*blink})`);
    const eye = eyePath(isPeek ? round : happy, surprise + joy);
    update(left, 'd', eye);
    update(right, 'd', wink ? eyePath(happy, wink) : eye);
    opacity(shine, surprise);
    opacity(blush, .8 * (wink + joy));
    opacity(mouth, wink + joy + surprise);
    opacity(oh, isPeek ? 1 : 0);
    opacity(smile, isPeek ? 0 : 1);
    transform(mouth, pivot(0,92, -8*wink, .65 + .35*(joy+surprise)));
    const hit = move === 'jab' ? pulse(340,405,470,675) : 0;
    opacity(impact, hit);
    if (hit) transform(impact, 'translate(65 -92) ' + pivot(512,500,0,1.08 + .28*ease((t-340)/330)));
    const sparkle = move === 'wink' ? pulse(320,500,940,1200) : 0;
    opacity(sparks, sparkle);
    if (sparkle) transform(sparks, pivot(1044,83,16*Math.sin(t/145),sparkle));
    const love = move === 'love' ? pulse(300,540,1160,1550) : 0;
    opacity(hearts, love);
    if (love) transform(hearts, `translate(0 ${116 - 185*ease((t-300)/1250)}) ` +
      pivot(972,86,0,love));
  }

  const sequence = ['wink', 'jab', 'peek', 'love'];
  let start = performance.now() + 620;
  let action = 0, taps = 0, frame;
  function animate(now) {
    if (reduced.matches) {
      syncMotion();
      return;
    }
    const elapsed = now - start;
    const index = (action + Math.floor(Math.max(0,elapsed)/3500)) % sequence.length;
    draw(sequence[index], Math.max(0,elapsed) % 3500, now);
    frame = requestAnimationFrame(animate);
  }

  button.addEventListener('pointermove', e => {
    if (reduced.matches || e.pointerType !== 'mouse') return;
    const box = button.getBoundingClientRect();
    lookX = ((e.clientX-box.left)/box.width - .5)*54;
    lookY = ((e.clientY-box.top)/box.height - .5)*58;
  });
  button.addEventListener('pointerleave', () => { lookX = lookY = 0; });
  button.addEventListener('click', () => {
    action = [1,3,2,0][taps++ % 4];
    start = performance.now();
    if (reduced.matches) draw(sequence[action], 970, 0);
  });

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (reduced.matches) {
      lookX = lookY = gazeX = gazeY = 0;
      draw('wink', 0, 0);
    } else {
      frame = requestAnimationFrame(animate);
    }
  }
  reduced.addEventListener('change', syncMotion);
  syncMotion();
})();
