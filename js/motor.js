// Stockfish (WebAssembly) dentro de Web Workers: todo el cálculo ocurre en el ordenador del visitante.
// Se usa la versión de un solo hilo y se lanzan varias copias: no exige cabeceras especiales
// al servidor, así que funciona en cualquier alojamiento estático gratuito.

const RUTA = new URL('../motor/stockfish-19-lite-single.js', import.meta.url).href;

export class Motor {
  constructor() {
    this.w = new Worker(RUTA);
    this.espera = null;
    this.ultima = null;
    this.w.onmessage = e => String(e.data).split('\n').forEach(l => this.#linea(l));
    this.w.onerror = e => { e.preventDefault?.(); this.#falla(new Error('El motor se ha detenido: ' + (e.message || 'error al cargar'))); };
  }

  #falla(err) {
    this.roto = err;
    this.espera?.no(err);
    this.espera = null;
  }

  #linea(l) {
    if (l.startsWith('info ') && l.includes(' score ') && !l.includes('bound')) {
      const s = /score (cp|mate) (-?\d+)/.exec(l), pv = / pv (.+)$/.exec(l);
      if (s && pv) this.ultima = { cp: s[1] === 'cp' ? +s[2] : null, mate: s[1] === 'mate' ? +s[2] : null, pv: pv[1].trim().split(/\s+/) };
    }
    if (this.espera && l.startsWith(this.espera.fin)) {
      const { si } = this.espera;
      this.espera = null;
      si(l);
    }
  }

  #pide(orden, fin, limite = 60000) {
    if (this.roto) return Promise.reject(this.roto);
    return new Promise((si, no) => {
      const t = setTimeout(() => this.#falla(new Error('El motor no responde')), limite);
      this.espera = { fin, si: v => { clearTimeout(t); si(v); }, no: e => { clearTimeout(t); no(e); } };
      this.w.postMessage(orden);
    });
  }

  async inicia() {
    await this.#pide('uci', 'uciok');
    this.w.postMessage('setoption name Hash value 32');
    await this.#pide('isready', 'readyok');
    return this;
  }

  async partidaNueva() {
    this.w.postMessage('ucinewgame');
    await this.#pide('isready', 'readyok');
  }

  /** Evalúa una posición. La puntuación va desde el punto de vista del bando que mueve. */
  async evalua({ jugadas, fen }, nodos) {
    this.ultima = null;
    this.w.postMessage(fen ? `position fen ${fen}` : `position startpos${jugadas.length ? ' moves ' + jugadas.join(' ') : ''}`);
    await this.#pide(`go nodes ${nodos}`, 'bestmove', 120000);
    if (!this.ultima) throw new Error('El motor no ha devuelto evaluación');
    return this.ultima;
  }

  cierra() {
    this.w.terminate();
    this.#falla(new Error('cerrado'));
  }
}

// ---------- Caché en el navegador: una partida ya analizada no se repite nunca ----------

const abre = () => new Promise((si, no) => {
  const r = indexedDB.open('perfil-ajedrez', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('analisis');
  r.onsuccess = () => si(r.result);
  r.onerror = () => no(r.error);
});
let bd;
async function almacen(modo, f) {
  try {
    bd ??= await abre();
    return await new Promise((si, no) => {
      const r = f(bd.transaction('analisis', modo).objectStore('analisis'));
      r.onsuccess = () => si(r.result);
      r.onerror = () => no(r.error);
    });
  } catch { return undefined; } // navegación privada, disco lleno...: se sigue sin caché
}

export const NIVELES = {
  rapido: { nodos: 50000, nombre: 'Rápido' },
  normal: { nodos: 150000, nombre: 'Normal' },
  profundo: { nodos: 500000, nombre: 'Profundo' },
};

async function leeCache(id, nodos) {
  for (const n of Object.values(NIVELES).map(x => x.nodos).filter(n => n >= nodos)) {
    const v = await almacen('readonly', s => s.get(`${id}|${n}`));
    if (v) return v;
  }
}

/**
 * Analiza todas las partidas repartiéndolas entre varios motores.
 * Rellena p.evals = [{cp, mate, pv}] (desde blancas), una por posición.
 */
export async function analizaPartidas(partidas, { nodos, motores, avance, senal }) {
  const pendientes = [];
  let posHechas = 0, hechas = 0, deCache = 0, ahora = null;
  for (const p of partidas) {
    const v = await leeCache(p.id, nodos);
    if (v && v.length === p.plys.length + 1) { p.evals = v; hechas++; deCache++; }
    else pendientes.push(p);
  }
  const posTotal = pendientes.reduce((a, p) => a + p.plys.length + 1, 0);
  const t0 = performance.now();
  const informa = () => avance({ hechas, total: partidas.length, posHechas, posTotal, deCache, ahora, seg: (performance.now() - t0) / 1000 });
  informa();
  if (!pendientes.length) return;

  const aperturas = new Map(); // las primeras posiciones se repiten mucho entre partidas
  const fallos = [];
  let sig = 0;

  async function trabajador() {
    let m;
    try { m = await new Motor().inicia(); }
    catch (e) { fallos.push(e); return; }
    const parar = () => m.cierra();
    senal.addEventListener('abort', parar);
    let p, intentos = 0;
    try {
      while (!senal.aborted && (p = pendientes[sig++])) {
        await m.partidaNueva();
        const uci = p.plys.map(x => x.uci), evals = new Array(uci.length + 1);
        for (let i = uci.length; i >= 0; i--) { // de atrás adelante: la memoria del motor ayuda
          if (i === uci.length && p.fin) {
            evals[i] = { cp: p.fin === 'mate' ? (i % 2 ? 1000 : -1000) : 0, mate: null, pv: [] };
          } else {
            const jug = uci.slice(0, i), clave = i <= 14 ? jug.join(' ') : null;
            let r = clave !== null ? aperturas.get(clave) : null;
            if (!r) {
              const e = await m.evalua({ jugadas: jug }, nodos), s = i % 2 ? -1 : 1;
              r = { cp: e.cp === null ? null : e.cp * s, mate: e.mate === null ? null : e.mate * s, pv: e.pv.slice(0, 9) };
              if (clave !== null) aperturas.set(clave, r);
            }
            evals[i] = r;
          }
          posHechas++;
          if (posHechas % 8 === 0) { ahora = { p, i }; informa(); }
        }
        p.evals = evals;
        almacen('readwrite', s => s.put(evals, `${p.id}|${nodos}`));
        hechas++;
        informa();
      }
    } catch (e) {
      if (!senal.aborted) fallos.push(e);
    } finally {
      senal.removeEventListener('abort', parar);
      m.cierra();
    }
  }
  await Promise.all(Array.from({ length: Math.min(motores, pendientes.length) }, trabajador));
  if (!senal.aborted && !partidas.some(p => p.evals)) throw fallos[0] ?? new Error('No se ha podido arrancar el motor');
}
