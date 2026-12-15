// Tablero en pantalla, ejercicios con tus propios errores y repaso de partidas.
import { Chess } from '../lib/chess.js';
import { leerFEN, casilla, nombreCasilla, esBlanca, NOMBRE_PIEZA } from './tablero.js';
import { probVictoria, LEVE, ERROR, GRAVE, TIPOS } from './jugadas.js';
import { Motor } from './motor.js';
import { esc, num, lineas } from './graficos.js';

const RUTA = new URL('../piezas/', import.meta.url).href;

/** Pinta un tablero. flechas: [{uci, c}], c = 'buena' | 'mala'. */
export function pinta(el, { fen, negras = false, flechas = [], marca = [], alPulsar }) {
  const b = leerFEN(fen), v = i => (negras ? 63 - i : i);
  el.className = 'tablero';
  el.innerHTML = Array.from({ length: 64 }, (_, k) => {
    const i = v(k), p = b[i], osc = ((i >> 3) + i) % 2, et = nombreCasilla(i);
    const nombre = p ? `${NOMBRE_PIEZA[p.toLowerCase()]} ${esBlanca(p) ? 'blancas' : 'negras'}` : 'vacía';
    const coord = (k % 8 === 0 ? `<i class="fila">${et[1]}</i>` : '') + (k >= 56 ? `<i class="col">${et[0]}</i>` : '');
    const pieza = p ? `<img alt="" draggable="false" src="${RUTA}${esBlanca(p) ? 'w' : 'b'}${p.toUpperCase()}.svg">` : '';
    const cl = `cas ${osc ? 'osc' : 'cla'}${marca.includes(i) ? ' marca' : ''}`;
    return alPulsar ? `<button class="${cl}" data-c="${i}" aria-label="${et}, ${nombre}">${coord}${pieza}</button>` : `<div class="${cl}">${coord}${pieza}</div>`;
  }).join('') + (flechas.length ? `<svg viewBox="0 0 8 8" aria-hidden="true">${flechas.map(f => {
    const [a, d] = [casilla(f.uci), casilla(f.uci.slice(2, 4))].map(v), x1 = a % 8 + .5, y1 = (a >> 3) + .5, x2 = d % 8 + .5, y2 = (d >> 3) + .5;
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, bx = x2 - ux * .42, by = y2 - uy * .42;
    return `<g class="fl-${f.c}"><line x1="${x1 + ux * .2}" y1="${y1 + uy * .2}" x2="${bx}" y2="${by}"/><polygon points="${x2},${y2} ${bx - uy * .24},${by + ux * .24} ${bx + uy * .24},${by - ux * .24}"/></g>`;
  }).join('')}</svg>` : '');
  if (alPulsar) el.onclick = e => { const c = e.target.closest('[data-c]'); if (c) alPulsar(+c.dataset.c); };
}

export function enSan(fen, ucis) {
  const ch = new Chess(fen), res = [];
  for (const u of ucis) { try { res.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } }
  return res;
}
/** Pasa a notación española: caballo C, alfil A, torre T, dama D, rey R. */
export const esp = san => san.replace(/[KQRBN]/g, c => ({ K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' }[c]));
export const variante = (fen, ucis) => {
  let n = +fen.split(' ')[5], blanco = fen.split(' ')[1] === 'w';
  return enSan(fen, ucis).map((s, k) => { const t = blanco ? `${n}.${esp(s)}` : (k ? esp(s) : `${n}...${esp(s)}`); if (!blanco) n++; blanco = !blanco; return t; }).join(' ');
};

const MOT = { doble: 'ataque doble', clavada: 'clavada', enfilada: 'enfilada', descubierta: 'ataque a la descubierta', combinacion: 'combinación', mate: 'mate', gratis: 'material gratis', destino: 'movida a una casilla atacada', amenaza: 'amenaza ignorada', defensor: 'quedó sin defensa' };
export const nombreMotivo = id => MOT[id] ?? id;
const textoTipo = m => (m.tipo ? TIPOS[m.tipo] + (m.motivo && m.motivo !== 'mate' ? ` (${nombreMotivo(m.motivo)})` : '') : '');

let motor;
async function evalua(fen) {
  motor ??= new Motor().inicia();
  try { return await (await motor).evalua({ fen }, 200000); }
  catch (e) { motor = null; throw e; }
}

export function ejercicios(raiz, R, abrirPartida) {
  raiz.innerHTML = `<div class="ejer"><div><div class="tab"></div></div><div class="ejer-panel">
    <div class="filtros"><label>Tipo <select class="f-tipo"><option value="">Todos</option>${[...new Set(R.ejercicios.map(e => e.m.tipo))].map(t => `<option value="${t}">${TIPOS[t]}</option>`).join('')}</select></label>
    <label>Fase <select class="f-fase"><option value="">Todas</option><option value="apertura">Apertura</option><option value="medio">Medio juego</option><option value="final">Final</option></select></label></div>
    <p class="cont"></p><p class="turno"></p><p class="resp" aria-live="polite"></p>
    <div class="botones"><button class="sol">Ver solución</button><button class="ver">Ver la partida</button><button class="sig prim">Siguiente</button></div></div></div>`;
  const $ = s => raiz.querySelector(s), tab = $('.tab');
  let lista = [], k = 0, sel = null, libre = true, turno = 0;
  const negras = e => e.m.i % 2 === 1, fenDe = e => e.p.plys[e.m.i].fen;

  const muestra = () => {
    const e = lista[k];
    sel = null; libre = true; turno++;
    $('.botones').hidden = !e;
    if (!e) { $('.cont').textContent = 'No hay ejercicios con ese filtro.'; $('.turno').textContent = $('.resp').textContent = ''; tab.innerHTML = ''; return; }
    $('.cont').textContent = `Ejercicio ${k + 1} de ${lista.length}`;
    $('.turno').textContent = `Juegan ${negras(e) ? 'negras' : 'blancas'}. En la partida fallaste aquí (jugada ${e.m.n}). ¿Qué harías ahora?`;
    $('.resp').textContent = 'Pulsa una pieza y después su casilla de destino.';
    dibuja();
  };
  const dibuja = (extra = {}) => {
    const e = lista[k];
    pinta(tab, { fen: fenDe(e), negras: negras(e), marca: sel === null ? [] : [sel], alPulsar: pulsa, ...extra });
  };
  const solucion = pre => {
    const e = lista[k];
    libre = false;
    dibuja({ flechas: [{ uci: e.m.mejor, c: 'buena' }, { uci: e.m.uci, c: 'mala' }] });
    $('.resp').textContent = `${pre}Lo mejor era ${variante(fenDe(e), e.p.evals[e.m.i].pv.slice(0, 5))}. En la partida jugaste ${esp(e.m.san)} y perdiste ${num(e.m.loss, 0)} puntos de probabilidad de victoria: ${textoTipo(e.m).toLowerCase()}. El rival podía seguir con ${variante(e.p.plys[e.m.i + 1]?.fen ?? e.p.fenFinal, e.p.evals[e.m.i + 1].pv.slice(0, 4)) || 'mate'}.`;
  };
  const pulsa = async c => {
    if (!libre) return;
    const e = lista[k], fen = fenDe(e), ch = new Chess(fen), et = nombreCasilla(c), p = ch.get(et), miTurno = turno;
    if (p && p.color === ch.turn()) { sel = sel === c ? null : c; dibuja(); return; }
    if (sel === null) return;
    let j;
    try { j = ch.move({ from: nombreCasilla(sel), to: et, promotion: 'q' }); } catch { sel = null; dibuja(); return; }
    sel = null;
    const uci = j.from + j.to + (j.promotion || '');
    if (uci === e.m.mejor || ch.isCheckmate()) return solucion('Correcto. ');
    if (uci === e.m.uci) { dibuja(); $('.resp').textContent = `${esp(j.san)} es justo lo que jugaste en la partida. Busca otra cosa.`; return; }
    libre = false;
    pinta(tab, { fen: ch.fen(), negras: negras(e) });
    $('.resp').textContent = `Comprobando ${esp(j.san)} con Stockfish…`;
    try {
      let w = 50;
      if (!ch.isGameOver()) { const r = await evalua(ch.fen()), s = ch.turn() === 'w' ? 1 : -1; w = probVictoria({ cp: r.cp === null ? null : r.cp * s, mate: r.mate === null ? null : r.mate * s }); if (negras(e)) w = 100 - w; }
      if (turno !== miTurno) return;
      const baja = e.m.wA - w;
      if (baja < LEVE) return solucion(`${esp(j.san)} también es buena. `);
      libre = true; dibuja();
      $('.resp').textContent = `${esp(j.san)} pierde unos ${num(baja, 0)} puntos. Inténtalo otra vez o mira la solución.`;
    } catch { if (turno === miTurno) { libre = true; dibuja(); $('.resp').textContent = 'No he podido comprobar esa jugada. Prueba otra o mira la solución.'; } }
  };
  const filtra = (tipos = null) => {
    const t = $('.f-tipo').value, f = $('.f-fase').value;
    lista = R.ejercicios.filter(e => (tipos ? tipos.includes(e.m.tipo) : !t || e.m.tipo === t) && (!f || e.m.fase === f));
    k = 0; muestra();
  };
  $('.f-tipo').onchange = $('.f-fase').onchange = () => filtra();
  $('.sol').onclick = () => solucion('');
  $('.sig').onclick = () => { k = (k + 1) % lista.length; muestra(); };
  $('.ver').onclick = () => abrirPartida(lista[k].p, lista[k].m.i);
  filtra();
  return { practica(tipos, fase) { $('.f-tipo').value = tipos?.length === 1 ? tipos[0] : ''; $('.f-fase').value = fase ?? ''; filtra(tipos); raiz.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
}

/** Ventana de repaso de una partida. i = posición en semijugadas. */
export function abrePartida(p, i = 0) {
  const d = document.createElement('dialog');
  d.className = 'partida';
  d.innerHTML = `<header><div><strong>${esc(p.jugadores[0])} – ${esc(p.jugadores[1])}</strong><span>${esc(p.apertura)}</span></div><button class="cerrar" aria-label="Cerrar">✕</button></header>
    <div class="ejer"><div><div class="tab"></div><div class="botones"><button data-d="-999" aria-label="Inicio">⏮</button><button data-d="-1" aria-label="Anterior">◀</button><button data-d="1" aria-label="Siguiente">▶</button><button data-d="999" aria-label="Final">⏭</button></div></div>
    <div class="ejer-panel"><p class="com" aria-live="polite"></p><div class="graf"></div><ol class="jugadas"></ol>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Abrir la partida original</a>` : ''}</div></div>`;
  document.body.append(d);
  const N = p.plys.length, movs = p.plys.map((_, k) => p.lados[k % 2].movs[k >> 1]), w = p.yo.w;
  const marca = m => (m.loss >= GRAVE ? '??' : m.loss >= ERROR ? '?' : m.loss >= LEVE ? '?!' : '');
  const ol = d.querySelector('.jugadas');
  ol.innerHTML = movs.map((m, k) => `${k % 2 ? '' : `<li><span>${m.n}.</span>`}<button data-k="${k + 1}" class="${marca(m) ? 's' + marca(m).replace('?!', '1').replace('??', '3').replace('?', '2') : ''}">${esp(m.san)}${marca(m)}</button>${k % 2 ? '</li>' : ''}`).join('');
  const ve = k => {
    i = Math.max(0, Math.min(N, k));
    const m = i ? movs[i - 1] : null, fen = i < N ? p.plys[i].fen : p.fenFinal, fl = [];
    if (m) { fl.push({ uci: m.uci, c: m.loss >= LEVE ? 'mala' : 'neutra' }); if (m.loss >= LEVE) fl.push({ uci: m.mejor, c: 'buena' }); }
    pinta(d.querySelector('.tab'), { fen, negras: p.color === 1, flechas: fl });
    d.querySelector('.com').textContent = !m ? 'Posición inicial.' : `${m.n}${(i - 1) % 2 ? '...' : '.'}${esp(m.san)}${marca(m)} · tu probabilidad de victoria: ${num(w[i], 0)} %.${m.loss >= LEVE ? ` ${(i - 1) % 2 === p.color ? 'Pierdes' : 'Tu rival pierde'} ${num(m.loss, 0)} puntos. Mejor ${variante(p.plys[i - 1].fen, p.evals[i - 1].pv.slice(0, 4))}.${m.tipo ? ` ${textoTipo(m)}.` : ''}` : ''}`;
    ol.querySelector('.act')?.classList.remove('act');
    const a = ol.querySelector(`[data-k="${i}"]`);
    if (a) { a.classList.add('act'); ol.scrollTop = a.offsetTop - ol.offsetTop - 60; }
  };
  d.onclick = e => { const b = e.target.closest('button'); if (e.target === d || b?.classList.contains('cerrar')) d.close(); else if (b?.dataset.d) ve(i + +b.dataset.d); else if (b?.dataset.k) ve(+b.dataset.k); };
  d.onkeydown = e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); ve(i + s); } };
  d.onclose = () => d.remove();
  d.showModal();
  lineas(d.querySelector('.graf'), { series: [{ c: 'yo', p: w.map((y, x) => ({ x: x / 2, y })) }], y: [0, 100], ejeX: 'Jugada', alto: 150, fy: v => v + ' %', ref: { v: 50, n: 'igualdad' }, pista: k => `${k ? `${movs[k - 1].n}${(k - 1) % 2 ? '...' : '.'}${esp(movs[k - 1].san)}` : 'Inicio'}\nTu probabilidad de victoria: ${num(w[k], 0)} %` });
  ve(i);
}
