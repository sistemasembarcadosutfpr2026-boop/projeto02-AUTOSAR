// temperature-gauge.js
const TemperatureGauge = (() => {
  const MIN = 0, MAX = 100;
  const ZONES = [
    { from: 0,  to: 40,  color: '#3b82f6' },
    { from: 40, to: 75,  color: '#22c55e' },
    { from: 75, to: 90,  color: '#f59e0b' },
    { from: 90, to: 100, color: '#ef4444' },
  ];
  const START_ANGLE = Math.PI * 0.75;
  const SWEEP       = Math.PI * 1.5;

  let canvas, ctx, cx, cy, radius;
  let current = 0, target = 0, rafId = null;

  const angleFor = (v) => START_ANGLE + ((v - MIN) / (MAX - MIN)) * SWEEP;
  const polar = (a, r) => ({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });

  function init(canvasId = 'temp-gauge') {
    canvas = document.getElementById(canvasId);
    if (!canvas) return;
    ctx = canvas.getContext('2d');

    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.width, cssH = canvas.height;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    ctx.scale(dpr, dpr);

    cx = cssW / 2; cy = cssH / 2;
    radius = Math.min(cssW, cssH) / 2 - 22;
    draw();
  }

  function drawArc(from, to, color, width) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, angleFor(from), angleFor(to));
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function drawTicks() {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let v = MIN; v <= MAX; v += 10) {
      const major = v % 20 === 0;
      const a = angleFor(v);
      const r1 = radius - 12;
      const r2 = radius - (major ? 22 : 18);
      const p1 = polar(a, r1), p2 = polar(a, r2);
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      if (major) {
        const l = polar(a, radius - 34);
        ctx.fillText(String(v), l.x, l.y);
      }
    }
    ctx.restore();
  }

  function drawNeedle(value) {
    const a = angleFor(value);
    const tip = polar(a, radius - 26);
    const b1 = polar(a + Math.PI / 2, 6);
    const b2 = polar(a - Math.PI / 2, 6);
    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(b2.x, b2.y);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 6;
    ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#1f2937'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawArc(MIN, MAX, 'rgba(255,255,255,0.10)', 14);
    ZONES.forEach(z => drawArc(z.from, z.to, z.color, 14));
    drawTicks();
    drawNeedle(current);
  }

  function updateReadout() {
    const el = document.getElementById('temp-big');
    if (el) el.textContent = current.toFixed(0);
  }

  function animate() {
    const diff = target - current;
    if (Math.abs(diff) < 0.05) {
      current = target; draw(); updateReadout(); rafId = null; return;
    }
    current += diff * 0.15;
    draw(); updateReadout();
    rafId = requestAnimationFrame(animate);
  }

  function setValue(v) {
    target = Math.max(MIN, Math.min(MAX, Number(v) || 0));
    if (rafId == null) rafId = requestAnimationFrame(animate);
  }

  return { init, setValue, getValue: () => target };
})();