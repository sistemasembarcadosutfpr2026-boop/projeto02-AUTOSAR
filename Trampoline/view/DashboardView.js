/* ============================================================================
     Responsabilidade: pintar DOM. Nunca altera estado de SWC, só assina portas.
   Substitui todo o "render" que antes vivia no script.js.
  /* ============================================================================
     ============================================================================ */
class DashboardView {
  constructor(rte, speedSensor, taskScheduler) {
    this.rte = rte;
    this.speedSensor = speedSensor;
    this.taskScheduler = taskScheduler;

    this.KMH_MIN = 0; this.KMH_MAX = 250; this.KMH_DEFAULT = 60;
    this.PULSE_WIDTH_MS = 80;
    this.TRACKS = [
      { key:"pulso 1000ms",  label:"Task_Acquisition", pin:"D8",  led:"L1", color:"#0bff48", baseMs:1000 },
      { key:"pulso 500 ms",  label:"Task_Processing",  pin:"D9",  led:"L2", color:"#4000b8", baseMs: 500 },
      { key:"pulso 200 ms",  label:"Task_Display",     pin:"D10", led:"L3", color:"#f39c12", baseMs: 200 },
      { key:"pulso 100 ms", label:"Task_Output",      pin:"D11", led:"L4", color:"#e74c3c", baseMs: 100 },
      { key:"pulso 50 ms", label:"Task_CAN",         pin:"D6",  led:"L5", color:"#8e44ad", baseMs:  50 },
    ];

    this.el = Object.create(null);
    this.refs = null;
    this.startAt = performance.now();
    this._lastKmh = this.KMH_DEFAULT;

    this.buildUI();
    this.bindPorts();
  }

  // ---------- UI ----------
  buildUI() {
    const root = document.querySelector("[data-sinallab-root]");
    if (!root) return console.warn("[DashboardView] <main data-sinallab-root> ausente");
    root.innerHTML = "";

    const header = document.createElement("header");
    header.className = "sinallab__header";


    header.innerHTML = `
      <div>
        <h1 class="sinallab__title">PROJETO 2 UTFPR-PG· AUTOMOTIVE INSTRUMENT CLUSTER MODULE USING TRAMPOLINE RTOS - OSEK-VDX</h1>
        <p class="sinallab__subtitle">
        • Application Layer (SWCs - Software Components): lógica principal do sistema (ex.: controle de temperatura, velocidade, etc).
          • RTE (Runtime Environment): É o  barramento virtual. Ele conecta os SWCs entre si e faz a ponte entre os SWCs e o BSW ).
          • BSW (Basic Software): É a camada que lida diretamente com o hardware e serviços básicos. 
          No AUTOSAR completo,  subdivide em Services, ECU Abstraction e MCAL (Microcontroller Abstraction Layer).

        </p>
      </div>
      <div class="controls">
        <button id="btn-start" class="btn btn--primary" type="button">Start</button>
        <button id="btn-stop"  class="btn btn--danger"  type="button">Stop</button>
        <button id="btn-reset" class="btn btn--ghost"   type="button">Reset</button>
      </div>`;

      
    root.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "grid";

    const speedCard = document.createElement("section");
    speedCard.className = "speed-card";
    speedCard.innerHTML = `
      <h2 class="speed-card__title">Velocidade</h2>
      <div class="speed-card__gauge">
        <canvas id="gauge" width="260" height="260" aria-label="Velocímetro"></canvas>
        <div class="speed-card__readout">
          <span id="kmh-big" class="speed-card__kmh">${this.KMH_DEFAULT}</span>
          <span class="speed-card__unit">km/h</span>
        </div>
      </div>
      <div class="speed-controls">
        <input id="speed-range" class="speed-input" type="range"
               min="${this.KMH_MIN}" max="${this.KMH_MAX}" step="1" value="${this.KMH_DEFAULT}">
        <div class="speed-buttons">
          <button id="btn-slower" class="btn btn--ghost" type="button">−10</button>
          <button id="btn-faster" class="btn btn--ghost" type="button">+10</button>
        </div>
        <div class="speed-presets">
          ${[0, 30, 60, 90, 120, 150, 180, 210, 250].map(v =>
            `<button type="button" class="btn btn--preset ${v===this.KMH_DEFAULT?"is-active":""}" data-kmh="${v}">${v}</button>`
          ).join("")}
        </div>
      </div>`;
      
    grid.appendChild(speedCard);

    const telemetry = document.createElement("section");
    telemetry.className = "telemetry";
    telemetry.innerHTML = `
      <div class="telemetry__item"><span class="telemetry__label">Estado</span><strong class="telemetry__value" id="tlm-state">rodando</strong></div>
      <div class="telemetry__item"><span class="telemetry__label">Fator Multiplicador de aceleração (speed factor)</span><strong class="telemetry__value" id="tlm-factor">1,67×</strong></div>
      <div class="telemetry__item"><span class="telemetry__label">Pulsos</span><strong class="telemetry__value" id="tlm-pulses">0</strong></div>
      <div class="telemetry__item"><span class="telemetry__label">Uptime</span><strong class="telemetry__value" id="tlm-uptime">0,0 s</strong></div>`;
    grid.appendChild(telemetry);
    root.appendChild(grid);

    const list = document.createElement("div");
    list.className = "tracklines";
    for (const t of this.TRACKS) {
      const card = document.createElement("div");
      card.id = t.key; card.className = "trackline";
      card.dataset.led = t.led; card.dataset.pin = t.pin;
      card.style.setProperty("--color", t.color);
      card.innerHTML = `
        <span class="trackline__dot"></span>
        <div class="trackline__name"><strong>${t.label}</strong><span>${t.key} · ${t.pin} · ${t.led}</span></div>
        <div class="trackline__period">${t.baseMs} ms</div>
        <div class="trackline__count">0</div>
        <div class="trackline__bar"><div class="trackline__fill"></div></div>`;
      list.appendChild(card);
      
      this.el[t.key] = {
        card: card,
        count: card.querySelector(".trackline__count"),
        period: card.querySelector(".trackline__period"),
        fill: card.querySelector(".trackline__fill"),
        base: t.baseMs, lastActive: false, lastCount: -1, lastPeriod: -1,
      };
    }
    root.appendChild(list);

    const footer = document.createElement("footer");
    footer.className = "sinallab__footer";
    footer.innerHTML = `
      <span>Atalhos: <strong>Espaço</strong> start/stop · <strong>↑/↓</strong> acelerar/frear</span>
      <span>Chrome/Edge · <strong>127.0.0.1:5500</strong> · LCD 1602A via I²C</span>`;
    root.appendChild(footer);

    this.refs = {
      gauge: root.querySelector("#gauge"),
      kmhBig: root.querySelector("#kmh-big"),
      range: root.querySelector("#speed-range"),
      factor: root.querySelector("#tlm-factor"),
      pulses: root.querySelector("#tlm-pulses"),
      uptime: root.querySelector("#tlm-uptime"),
      state: root.querySelector("#tlm-state"),
      presets: [...root.querySelectorAll(".btn--preset")],
    };

    root.querySelector("#btn-start").addEventListener("click", () => this.setRunning(true));
    root.querySelector("#btn-stop" ).addEventListener("click", () => this.setRunning(false));
    root.querySelector("#btn-reset").addEventListener("click", () => this.reset());
    root.querySelector("#btn-slower").addEventListener("click", () => this.changeSpeed(-10));
    root.querySelector("#btn-faster").addEventListener("click", () => this.changeSpeed(+10));
    this.refs.range.addEventListener("input", () => this.setSpeed(parseFloat(this.refs.range.value)));
    this.refs.presets.forEach(p =>
      p.addEventListener("click", () => this.setSpeed(parseFloat(p.dataset.kmh))));

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space")     { e.preventDefault(); this.setRunning(!this._running); }
      if (e.code === "ArrowUp")   { e.preventDefault(); this.changeSpeed(+10); }
      if (e.code === "ArrowDown") { e.preventDefault(); this.changeSpeed(-10); }
    });

    this._running = true;
    this.drawGauge(this.KMH_DEFAULT);
    this.startTicker();
  }

  bindPorts() {
    this.speedSensor.port_out.subscribe((kmh) => {
      if (kmh === this._lastKmh) return;
      this._lastKmh = kmh;
      if (this.refs) {
        this.refs.kmhBig.textContent = kmh;
        this.refs.range.value = kmh;
        this.refs.factor.textContent = kmh > 0 ? `${(250/kmh).toFixed(2).replace(".",",")}×` : "—";
        this.refs.presets.forEach(p =>
          p.classList.toggle("is-active", Number(p.dataset.kmh) === Math.round(kmh)));
        this.drawGauge(kmh);
      }
      for (const t of this.TRACKS) this.paintPeriod(t.key, kmh);
      if (kmh <= 0) this.setRunning(false);
    });

    this.taskScheduler.port_state_out.subscribe((payload) => {
      const { state, counts, odo } = payload;
      for (const t of this.TRACKS) {
        const e = this.el[t.key]; if (!e) continue;
        const on = !!state[t.key];
        if (on !== e.lastActive) {
          e.card.classList.toggle("active", on);
          e.lastActive = on;
        }
        const c = counts[this.TRACKS.indexOf(t)];
        if (c !== e.lastCount) { e.count.textContent = c.toLocaleString("pt-BR"); e.lastCount = c; }
      }
      if (this.refs) this.refs.pulses.textContent = odo.toLocaleString("pt-BR");
    });
  }

  setSpeed(kmh) {
    const v = Math.max(this.KMH_MIN, Math.min(this.KMH_MAX, Math.round(kmh)));
    this.speedSensor.setSpeed(v);
    if (v > 0 && !this._running) this.setRunning(true);
    if (v === 0) this.setRunning(false);
  }
  changeSpeed(delta) { this.setSpeed(this._lastKmh + delta); }

  setRunning(on) {
    this._running = on;
    if (this.refs) this.refs.state.textContent = on ? "rodando" : "parado";
    if (!on) this.speedSensor.setSpeed(0);
    else if (this.speedSensor.speedKmh === 0) this.speedSensor.setSpeed(this.KMH_DEFAULT);
    if (on) this.startAt = performance.now();
  }

  reset() {
    for (const t of this.taskScheduler.tracks) { t.count = 0; t.nextAt = 0; }
    this.taskScheduler.odoPulses = 0;
    for (const t of this.TRACKS) {
      const e = this.el[t.key]; if (!e) continue;
      e.count.textContent = "0"; e.fill.style.width = "0%";
    }
    if (this.refs) { this.refs.pulses.textContent = "0"; this.refs.uptime.textContent = "0,0 s"; }
    this.startAt = performance.now();
  }

  paintPeriod(key, kmh) {
    const e = this.el[key]; if (!e) return;
    const p = kmh > 0 ? Math.max(20, e.base * (250 / kmh)) : Infinity;
    const pRounded = Number.isFinite(p) ? Math.round(p) : -1;
    if (pRounded !== e.lastPeriod) {
      e.period.textContent = Number.isFinite(p) ? `${pRounded} ms` : "—";
      e.lastPeriod = pRounded;
    }
  }

  startTicker() {
    const tick = () => {
      requestAnimationFrame(tick);
      const now = performance.now();
      for (const t of this.TRACKS) {
        const e = this.el[t.key]; if (!e) continue;
        const k = this.taskScheduler.tracks[this.TRACKS.indexOf(t)];
        const period = this._lastKmh > 0 ? Math.max(20, e.base * (250/this._lastKmh)) : Infinity;
        if (!Number.isFinite(period) || !k.lastAt) continue;
        const prog = Math.min(250, Math.max(0, ((now - k.lastAt) / period) * 250));
        e.fill.style.width = prog.toFixed(1) + "%";
      }
      if (this.refs && this._running) {
        const sec = (now - this.startAt) / 1000;
        this.refs.uptime.textContent = `${sec.toFixed(1).replace(".", ",")} s`;
      }
    };
    requestAnimationFrame(tick);
  }

  // Velocímetro Automotivo (Escala 0-250)
  drawGauge(kmh) {
    const c = this.refs?.gauge; if (!c) return;
    const ctx = c.getContext("2d"), W = c.width, H = c.height;
    const cx = W / 2, cy = H / 2 + 10, R = Math.min(W, H) / 2 - 16;

    ctx.clearRect(0, 0, W, H);

    const A0 = Math.PI * 0.75;
    const A1 = Math.PI * 2.25;
    const span = A1 - A0;

    // 1. Fundo do velocímetro
    ctx.beginPath();
    ctx.arc(cx, cy, R + 10, 0, Math.PI * 2);
    ctx.fillStyle = "#504d34"; // Fundo escuro (painel)
    ctx.fill();

    // 2. Círculo interno
    ctx.beginPath();
    ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
    ctx.fillStyle = "#0d0e12";
    ctx.fill();

    // 3. Marcações (Ticks) e Números
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let v = 0; v <= this.KMH_MAX; v += 10) {
      const a = A0 + span * (v / this.KMH_MAX);
      const isMajor = v % 20 === 0;
      const isRedline = v >= 200;

      const len = isMajor ? 12 : 6;
      const thickness = isMajor ? 3 : 1.5;

      const x1 = cx + Math.cos(a) * (R - 8);
      const y1 = cy + Math.sin(a) * (R - 8);
      const x2 = cx + Math.cos(a) * (R - 8 - len);
      const y2 = cy + Math.sin(a) * (R - 8 - len);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = isRedline ? "#ff3b30" : (isMajor ? "#ffffff" : "#888888");
      ctx.lineWidth = thickness;
      ctx.stroke();

      if (isMajor) {
        const textR = R - 35;
        const tx = cx + Math.cos(a) * textR;
        const ty = cy + Math.sin(a) * textR;
        
        ctx.fillStyle = isRedline ? "#ff3b30" : "#ffffff";
        ctx.font = isRedline ? "bold 14px sans-serif" : "bold 12px sans-serif";
        ctx.fillText(v.toString(), tx, ty);
      }
    }

    // 4. Arco de progresso
    const frac = Math.max(0, Math.min(1, kmh / this.KMH_MAX));
    const Acur = A0 + span * frac;

    ctx.beginPath();
    ctx.arc(cx, cy, R - 2, A0, Acur);
    ctx.strokeStyle = kmh >= 200 ? "#ff3b30" : "#0b5fff";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.stroke();

    // 5. Ponteiro (Agulha)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Acur);
    
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    ctx.beginPath();
    ctx.moveTo(-15, -4);
    ctx.lineTo(R - 20, -1.5);
    ctx.lineTo(R - 15, 0);
    ctx.lineTo(R - 20, 1.5);
    ctx.lineTo(-15, 4);
    ctx.closePath();
    
    const grad = ctx.createLinearGradient(-15, 0, R, 0);
    grad.addColorStop(0, "#cccccc");
    grad.addColorStop(1, kmh >= 200 ? "#ff3b30" : "#0b5fff");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 6. Eixo central
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#2c2f38";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#0b5fff";
    ctx.fill();

    // 7. Fundo escuro para o texto digital
    ctx.beginPath();
    ctx.roundRect(cx - 45, cy + R - 70, 90, 40, 8);
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fill();

    // 8. Texto digital (km/h)
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 28px monospace";
    ctx.fillText(Math.round(kmh), cx, cy + R - 58);

    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#aaaaaa";
    ctx.fillText("km/h", cx, cy + R - 40);
  }
}

window.DashboardView = DashboardView;
//

//