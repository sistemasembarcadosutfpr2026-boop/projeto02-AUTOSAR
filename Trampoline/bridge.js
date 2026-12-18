/* ============================================================================
   bridge.js — BSW de Comunicação Web Serial para AUTOSAR (Otimizado)
   ============================================================================ */
(() => {
  "use strict";

  const BAUD = 115200;
  const state = { 
    port: null, 
    writer: null, 
    reader: null, 
    connected: false,
    syncTimer: null, // Guarda a referência do timer do LCD
    queue: [],       // Fila de comandos para não misturar os envios
    isSending: false // Flag de controle da fila
  };

  // 1. Cria o botão flutuante na tela
  function createStatusBadge() {
    const el = document.createElement("div");
    el.id = "serialBadge";
    el.style.cssText = `position: fixed; bottom: 14px; right: 14px; z-index: 9999;
      background: #15201b; color: #e6f0ea; border: 1px solid #233128;
      border-radius: 10px; padding: 10px 14px; font: 12px monospace;
      display: flex; gap: 10px; align-items: center; box-shadow: 0 4px 16px rgba(0,0,0,.4);`;
    
    el.innerHTML = `
      <span id="sbLamp" style="width:9px;height:9px;border-radius:50%;background:#ff5d5d;display:inline-block"></span>
      <span id="sbText">Arduino: Desconectado</span>
      <button id="sbConnect" style="background:#1e2c25;color:#e6f0ea;border:1px solid #233128;
        border-radius:6px;padding:4px 10px;cursor:pointer;font-family:inherit;font-size:11px;">🔌 Conectar USB</button>`;
    
    document.body.appendChild(el);
    document.getElementById("sbConnect").addEventListener("click", toggleSerial);
  }

  function setBadge(connected, msg) {
    document.getElementById("sbLamp").style.background = connected ? "#a3ff3f" : "#ff5d5d";
    document.getElementById("sbText").textContent = "Arduino: " + msg;
    document.getElementById("sbConnect").textContent = connected ? "🔌 Desconectar" : "🔌 Conectar USB";
  }

  // 2. Conexão Serial
  async function toggleSerial() {
    if (state.connected) return disconnectSerial();
    if (!("serial" in navigator)) return alert("Use Chrome/Edge em http://localhost:5500");

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: BAUD });
      state.port = port;
      state.writer = port.writable.getWriter();
      state.connected = true;
      setBadge(true, "Conectado");
      console.log("[bridge] Conectado ao Arduino");
      
      readLoop();
      
      // Inicia o envio do LCD (salva o ID do timer para não duplicar)
      state.syncTimer = setInterval(syncWithArduino, 500);
    } catch (e) {
      console.error("[bridge] Falha ao conectar:", e);
      setBadge(false, "Erro na Porta");
    }
  }

  async function disconnectSerial() {
    // Para o loop do LCD antes de fechar
    if (state.syncTimer) { clearInterval(state.syncTimer); state.syncTimer = null; }
    
    if (state.reader) { await state.reader.cancel().catch(()=>{}); state.reader = null; }
    if (state.writer) { state.writer.releaseLock(); state.writer = null; }
    if (state.port)  { await state.port.close().catch(()=>{}); state.port = null; }
    
    state.connected = false;
    state.queue = [];     // Limpa fila pendente
    state.isSending = false;
    setBadge(false, "Desconectado");
  }

  // 3. Envio de comandos com Fila (Evita bloqueio do Web Serial)
  function send(text) {
    if (!state.connected) return;
    state.queue.push(text);
    processQueue();
  }

  async function processQueue() {
    if (state.isSending || state.queue.length === 0 || !state.writer) return;
    
    state.isSending = true;
    const text = state.queue.shift(); // Pega o primeiro da fila
    
    try {
      await state.writer.write(new TextEncoder().encode(text));
    } catch (e) {
      console.warn("[bridge] Falha no envio:", e);
    }
    
    state.isSending = false;
    processQueue(); // Chama o próximo da fila
  }

  // 4. Lê respostas do Arduino
  async function readLoop() {
    const decoder = new TextDecoderStream();
    state.port.readable.pipeTo(decoder.writable).catch(() => {});
    state.reader = decoder.readable.getReader();
    let buf = "";
    try {
      while (true) {
        const { value, done } = await state.reader.read();
        if (done) break;
        buf += value;
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line && line !== "PONG") console.log("[arduino]", line);
        }
      }
    } catch (e) {}
  }

  // 5. Sincroniza a velocidade com o LCD
  let lastSpd = null;
  function syncWithArduino() {
    if (!state.connected) return;
    const kmhEl = document.getElementById("kmh-big");
    if (!kmhEl) return;

    const kmh = kmhEl.textContent;
    if (kmh !== lastSpd) {
      lastSpd = kmh;
      send(`SPD:${kmh}\n`);
    }
  }

  // 6. Observa os contadores para piscar os LEDs
  const TRACK_TO_LED = { pulses10: "L1", pulses20: "L2", pulses50: "L3", pulses100: "L4", pulses200: "L5" };
  function observePulses() {
    for (const [trackId, led] of Object.entries(TRACK_TO_LED)) {
      const track = document.getElementById(trackId);
      if (!track) continue;
      const countEl = track.querySelector(".trackline__count");
      if (!countEl) continue;

      let lastCount = countEl.textContent;
      new MutationObserver(() => {
        if (countEl.textContent !== lastCount) {
          lastCount = countEl.textContent;
          
          // Usa a fila para evitar colisões com a velocidade
          send(`${led}:ON\n`);
          setTimeout(() => send(`${led}:OFF\n`), 40);
        }
      }).observe(countEl, { childList: true, characterData: true, subtree: true });
    }
  }

  // 7. Inicialização
  window.addEventListener("DOMContentLoaded", () => {
    createStatusBadge();
    setTimeout(observePulses, 1000); 
  });
})();