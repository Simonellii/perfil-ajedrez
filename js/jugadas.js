// De evaluaciones del motor a jugadas comentadas: cuánto costó cada una, en qué fase, y por qué falló.
import { leerFEN, aplicar, casilla, valor, esBlanca, cambio, gananciaVariante, motivo } from './tablero.js';

/** Probabilidad de victoria (0-100) de las blancas. Fórmula de Lichess, ajustada con partidas humanas. */
export const probVictoria = e => {
  const cp = e.mate !== null ? (e.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, e.cp));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
};
const precisionJugada = perdida => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * perdida) - 3.1669 + 1));

export const LEVE = 5, ERROR = 10, GRAVE = 20;

export const TIPOS = {
  regalo: 'Pieza regalada',
  tactica: 'Táctica del rival no vista',
  matePermitido: 'Mate permitido',
  ocasion: 'Táctica propia desaprovechada',
  matePerdido: 'Mate desaprovechado',
  apertura: 'Error de planteamiento en la apertura',
  posicional: 'Error posicional',
  final: 'Error de técnica en el final',
};

function clasifica(b, m, antes, despues, blanco, fase) {
  const s = blanco ? 1 : -1;
  const mateA = antes.mate !== null ? antes.mate * s : 0, mateD = despues.mate !== null ? despues.mate * s : 0;
  if (mateA > 0 && !(mateD > 0)) return { tipo: 'matePerdido', motivo: 'mate' };
  if (mateD < 0 && !(mateA < 0)) return { tipo: 'matePermitido', motivo: 'mate' };

  const b2 = aplicar(b, m.uci), ganado = b[casilla(m.uci.slice(2, 4))] ? valor(b[casilla(m.uci.slice(2, 4))]) : 0;
  const ref = despues.pv;
  if (ref.length) {
    const d = casilla(ref[0].slice(2, 4)), o = casilla(ref[0]);
    if (b2[d] && esBlanca(b2[d]) === blanco) {
      const b3 = aplicar(b2, ref[0]);
      const neto = valor(b2[d]) - cambio(b3, d, blanco) - ganado;
      if (neto >= 2 && b2[o]) {
        const movida = d === casilla(m.uci.slice(2, 4));
        const yaAtacada = !movida && cambio(b, d, !blanco) >= 2;
        return { tipo: 'regalo', motivo: movida ? 'destino' : yaAtacada ? 'amenaza' : 'defensor', casilla: d, colgada: b2[d].toLowerCase() };
      }
    }
    if (gananciaVariante(b2, ref, !blanco) - ganado >= 2) {
      const x = motivo(b2, ref, !blanco);
      return { tipo: 'tactica', motivo: x.id, verdugo: x.pieza };
    }
  }
  if (antes.pv.length && gananciaVariante(b, antes.pv, blanco) - ganado >= 2) {
    const d = casilla(antes.pv[0].slice(2, 4));
    if (b[d] && cambio(b, d, blanco) >= 2) return { tipo: 'ocasion', motivo: 'gratis' };
    return { tipo: 'ocasion', motivo: motivo(b, antes.pv, blanco).id };
  }
  return { tipo: fase === 'apertura' ? 'apertura' : fase === 'final' ? 'final' : 'posicional', motivo: null };
}

function estructura(b) {
  let piezas = 0, damas = 0, torres = 0, menores = 0, peones = 0, bloqueados = 0, reyB, reyN;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const t = p.toLowerCase();
    if (t === 'p') { peones++; if (p === 'P' && b[i - 8] === 'p') bloqueados++; }
    else if (p === 'K') reyB = i;
    else if (p === 'k') reyN = i;
    else { piezas++; if (t === 'q') damas++; else if (t === 'r') torres++; else menores++; }
  }
  return { piezas, damas, torres, menores, peones, bloqueados, reyB, reyN };
}

const tipoFinal = e => e.damas ? 'con damas' : e.torres && e.menores ? 'torres y piezas menores' : e.torres ? 'torres' : e.menores ? 'piezas menores' : 'peones';

const media = v => v.reduce((a, x) => a + x, 0) / v.length;
const desv = v => { const m = media(v); return Math.sqrt(media(v.map(x => (x - m) ** 2))); };

/** Precisión de la partida al estilo Lichess: media ponderada por volatilidad y media armónica. */
function precisionPartida(W, movs, color) {
  const tam = Math.max(2, Math.min(8, Math.floor((W.length - 1) / 10)));
  const pesos = movs.map(m => {
    const a = Math.max(0, Math.min(m.i + 1 - tam, W.length - tam));
    return Math.max(0.5, Math.min(12, desv(W.slice(a, a + tam))));
  });
  const pond = movs.reduce((s, m, k) => s + m.acc * pesos[k], 0) / pesos.reduce((a, x) => a + x, 0);
  const arm = movs.length / movs.reduce((s, m) => s + 1 / Math.max(1, m.acc), 0);
  return (pond + arm) / 2;
}

/** Devuelve la partida con p.W (prob. de victoria de blancas por posición) y p.lados = [blancas, negras]. */
export function estudiaPartida(p) {
  const W = p.W = p.evals.map(probVictoria), N = p.plys.length;
  const lados = p.lados = [0, 1].map(c => ({ color: c, movs: [], puntos: p.puntos[c], elo: p.elo[c], enroque: null, partida: p }));
  const reloj = [p.base || null, p.base || null];
  let ultimoErr = [-99, -99], enFinal = false, primeraFinal = null;

  for (let i = 0; i < N; i++) {
    const m = p.plys[i], c = i % 2, blanco = c === 0, L = lados[c];
    const b = leerFEN(m.fen), e = estructura(b), n = (i >> 1) + 1;
    if (!enFinal && e.piezas <= 6) { enFinal = true; primeraFinal = tipoFinal(e); }
    const fase = enFinal ? 'final' : n <= 12 ? 'apertura' : 'medio';
    const wA = blanco ? W[i] : 100 - W[i], wD = blanco ? W[i + 1] : 100 - W[i + 1];
    const mejor = p.evals[i].pv[0];
    const loss = m.uci === mejor ? 0 : Math.max(0, wA - wD);
    const destino = casilla(m.uci.slice(2, 4)), fila = destino >> 3;

    const inicioReloj = reloj[c];
    let seg = null;
    if (m.reloj !== null && p.base) {
      if (inicioReloj !== null && n > 1) seg = Math.max(0, inicioReloj - m.reloj + p.inc);
      reloj[c] = m.reloj;
    }
    const b2 = aplicar(b, m.uci);
    const colgado = cambio(b2, destino, !blanco) - valor(b[destino]);
    const mov = {
      i, n, fase, loss, wA, wD, acc: precisionJugada(loss), pieza: m.pieza, captura: m.captura, san: m.san, uci: m.uci, mejor,
      jaque: /[+#]/.test(m.san), seg, relojAntes: inicioReloj, frac: inicioReloj !== null && p.base ? inicioReloj / p.base : null,
      destino, avance: blanco ? fila <= 3 : fila >= 4,
      sacrificio: colgado >= 2 && loss < LEVE && wD > 35 && m.san.indexOf('#') < 0,
      damas: e.damas === 2, sinDamas: e.damas === 0, cerrada: e.bloqueados >= 3, abierta: e.bloqueados <= 1 && e.peones <= 12,
      tipoFinal: enFinal ? tipoFinal(e) : null,
      enroquesOpuestos: fase === 'medio' && e.damas === 2 && Math.abs((e.reyB % 8) - (e.reyN % 8)) >= 4 && (e.reyB >> 3) === 7 && (e.reyN >> 3) === 0,
      trasError: L.movs.length - ultimoErr[c] <= 3 && wA > 10 && wA < 90,
      castigo: i > 0 && lados[1 - c].movs.at(-1)?.loss >= ERROR ? (loss < LEVE ? 1 : 0) : null,
      tipo: null, motivo: null,
    };
    if (/^O-O/.test(m.san)) L.enroque = { n, corto: !m.san.startsWith('O-O-O') };
    if (loss >= ERROR) {
      Object.assign(mov, clasifica(b, m, p.evals[i], p.evals[i + 1], blanco, fase));
      ultimoErr[c] = L.movs.length;
    }
    L.movs.push(mov);
  }
  p.final = primeraFinal;
  for (const L of lados) {
    L.acc = precisionPartida(W, L.movs, L.color);
    const w = W.map(x => (L.color ? 100 - x : x));
    L.max = Math.max(...w); L.min = Math.min(...w); L.w = w;
    L.graves = L.movs.filter(m => m.loss >= GRAVE).length;
    const tras12 = w[Math.min(24, N)];
    L.salidaApertura = N >= 20 ? tras12 : null;
  }
  p.yo = lados[p.color]; p.rival = lados[1 - p.color];
  return p;
}

/** Etiqueta de por qué se perdió una partida. */
export function causaDerrota(p) {
  const L = p.yo;
  if (/timeout/.test(p.motivoFin[p.color]) && L.w.at(-1) >= 30) return 'tiempo';
  if (L.max >= 80) return 'ganada';
  if ((L.w[Math.min(30, L.w.length - 1)] ?? 50) <= 25) return 'apertura';
  if (L.movs.some(m => m.loss >= GRAVE && m.wA >= 35)) return 'error';
  return 'poco';
}
