const byId = (id) => document.getElementById(id);
const canvas = byId('world');
const ctx = canvas.getContext('2d');
const targets = [[1.3, -1.7], [-1.5, -2.4], [1.8, -3.3], [-1.6, -1.1], [0.4, -3.8]];
const radius = 0.45;
const observations = [];
let run;
let arActive = false;

function begin(mode) {
  run = { id: crypto.randomUUID(), mode, cue: byId('cue').value, index: 0,
    position: [0, 0], previous: null, start: performance.now(), path: 0, misses: 0 };
  updateHud();
}

function measure() {
  const [x, z] = targets[run.index];
  const dx = x - run.position[0];
  const dz = z - run.position[1];
  return { dx, dz, distance: Math.hypot(dx, dz) };
}

function updateHud(forward = [0, -1]) {
  if (run.index === targets.length) {
    byId('status').textContent = 'Run complete. Export your results or start another run.';
    byId('guidance').textContent = '';
    return;
  }
  const { dx, dz, distance } = measure();
  const angle = Math.atan2(dx * -forward[1] + dz * forward[0], dx * forward[0] + dz * forward[1]);
  const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  const direction = arrows[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  byId('status').textContent = `Target ${run.index + 1} / ${targets.length} · ${run.cue === 'bearing' ? 'Direction + distance' : 'Distance only'}`;
  byId('guidance').textContent = `${run.cue === 'bearing' ? direction + '  ' : ''}${distance.toFixed(2)} m${distance <= radius ? ' · In capture range' : ''}`;
}

function move(position) {
  if (run.index >= targets.length) return;
  if (run.previous) {
    run.path += Math.hypot(position[0] - run.previous[0], position[1] - run.previous[1]);
  }
  run.position = position;
  run.previous = position;
}

function capture() {
  if (!run || run.index === targets.length) return;
  const { distance } = measure();
  if (distance > radius) {
    run.misses += 1;
    byId('guidance').textContent += ' · Too far to capture';
    return;
  }
  const now = performance.now();
  observations.push([run.id, run.mode, run.cue, run.index + 1,
    ((now - run.start) / 1000).toFixed(3), run.path.toFixed(2), run.misses, distance.toFixed(2)]);
  byId('export').disabled = false;
  run.index += 1;
  run.start = now;
  run.path = 0;
  run.misses = 0;
  updateHud();
}

function drawPreview() {
  const map = ([x, z]) => [420 + 80 * x, 350 + 80 * z];
  ctx.fillStyle = '#142d39';
  ctx.fillRect(0, 0, 840, 440);
  ctx.strokeStyle = '#34515e';
  for (let x = 20; x < 840; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 440); ctx.stroke();
  }
  for (let y = 30; y < 440; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(840, y); ctx.stroke();
  }
  const dot = (position, color, size) => {
    ctx.beginPath(); ctx.arc(...map(position), size, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  };
  if (run.index < targets.length && measure().distance <= 0.85) {
    dot(targets[run.index], '#ffb66b', 10);
  }
  dot(run.position, '#75e6c6', 8);
}

function step(dx, dz) {
  if (arActive || run?.mode !== 'desktop' || run.index >= targets.length) return;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  move([clamp(run.position[0] + dx * .25, -4.8, 4.8),
    clamp(run.position[1] + dz * .25, -4.25, 1)]);
  updateHud();
  drawPreview();
}

byId('preview').onclick = () => {
  begin('desktop');
  run.previous = run.position;
  byId('stage').hidden = false;
  drawPreview();
};

document.querySelectorAll('[data-move]').forEach((button) => {
  button.onclick = () => step(...button.dataset.move.split(',').map(Number));
});
const keys = { ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };
window.addEventListener('keydown', (event) => {
  if (!keys[event.key] || arActive || run?.mode !== 'desktop' || event.target instanceof HTMLSelectElement) return;
  event.preventDefault();
  step(...keys[event.key]);
});
byId('capture').onclick = () => { capture(); drawPreview(); };
byId('export').onclick = () => {
  const header = 'run_id,mode,cue,target,elapsed_s,path_m,failed_captures,capture_distance_m';
  const csv = [header, ...observations.map((row) => row.join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'spatial-cue-trials.csv' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

try {
  if (await navigator.xr?.isSessionSupported('immersive-ar')) {
    byId('ar').disabled = false;
    byId('availability').textContent = 'Mobile AR requires a clear, level search area of about 4 × 5 m.';
  } else {
    byId('availability').textContent = 'Immersive AR is unavailable here. The desktop preview is ready.';
  }
} catch {
  byId('availability').textContent = 'Could not check AR support. The desktop preview is ready.';
}

byId('ar').onclick = async () => {
  byId('ar').disabled = true;
  byId('preview').disabled = true;
  arActive = true;
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'dom-overlay', 'local-floor'],
      domOverlay: { root: byId('overlay') }
    });
    const { startAR } = await import('./xr.js');
    byId('stage').hidden = true;
    byId('arControls').hidden = false;
    byId('status').textContent = 'Aim at the floor near your feet, then place the search area.';
    byId('guidance').textContent = '';
    await startAR(session, { byId, targets, begin, move, capture, updateHud, getRun: () => run, measure });
  } catch (error) {
    if (session) await session.end().catch(() => {});
    byId('availability').textContent = `Could not start AR (${error.name}). Try the desktop preview.`;
  } finally {
    arActive = false;
    run = null;
    byId('arControls').hidden = true;
    byId('stage').hidden = true;
    byId('ar').disabled = false;
    byId('preview').disabled = false;
    byId('status').textContent = 'Choose a mode to begin.';
    byId('guidance').textContent = '';
  }
};
