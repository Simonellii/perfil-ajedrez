// La «placa»: un tablero en rayos X. En el inicio repite una partida célebre; durante el análisis
// enseña la posición que Stockfish está mirando en ese momento.
import { leerFEN, ataques, casilla, esBlanca } from './tablero.js';
import { esp } from './visor.js';
import { DEMO } from './demo.js';

const RUTA = new URL('../piezas/', import.meta.url).href;
const $ = s => document.querySelector(s);
const capa = $('#placa-piezas'), rayos = $('#placa-rayos'), pie = $('#placa-pie'), dato = $('#placa-dato'), curva = $('#placa-curva');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let puestas = []; // [{p, s, el}]

const situa = (el, s) => { el.style.transform = `translate(${(s % 8) * 100}%, ${(s >> 3) * 100}%)`; };

/** Pasa del tablero actual al nuevo moviendo las piezas que siguen en juego. */
function coloca(fen) {
  const b = leerFEN(fen), faltan = [], libres = [], quedan = [];
  for (const x of puestas) (b[x.s] === x.p ? quedan : libres).push(x);
  const ocupadas = new Set(quedan.map(x => x.s));
  for (let s = 0; s < 64; s++) if (b[s] && !ocupadas.has(s)) faltan.push(s);
  for (const s of faltan) {
    const k = libres.findIndex(x => x.p === b[s]);
    if (k >= 0) { const [x] = libres.splice(k, 1); x.s = s; situa(x.el, s); quedan.push(x); continue; }
    const el = new Image();
    el.alt = ''; el.draggable = false;
    el.className = esBlanca(b[s]) ? 'hueso' : 'sombra';
    el.src = `${RUTA}${esBlanca(b[s]) ? 'w' : 'b'}${b[s].toUpperCase()}.svg`;
    situa(el, s);
    capa.append(el);
    quedan.push({ p: b[s], s, el });
  }
  for (const x of libres) { x.el.classList.add('fuera'); setTimeout(() => x.el.remove(), 400); }
  puestas = quedan;
  return b;
}

/** Rayos desde una casilla hacia todo lo que domina la pieza que hay en ella. */
function irradia(b, uci) {
  if (!uci) { rayos.innerHTML = ''; return; }
  const o = casilla(uci), d = casilla(uci.slice(2, 4)), xy = s => [(s % 8) + .5, (s >> 3) + .5], [x, y] = xy(d), [ox, oy] = xy(o);
  const lineas = b[d] ? ataques(b, d).filter(s => !b[s] || esBlanca(b[s]) !== esBlanca(b[d])).map(s => { const [a, c] = xy(s); return `<line x1="${x}" y1="${y}" x2="${a}" y2="${c}" pathLength="1"/>${b[s] && esBlanca(b[s]) !== esBlanca(b[d]) ? `<circle cx="${a}" cy="${c}" r=".46"/>` : ''}`; }).join('') : '';
  rayos.innerHTML = `<rect x="${ox - .5}" y="${oy - .5}" width="1" height="1"/><rect x="${x - .5}" y="${y - .5}" width="1" height="1"/>${lineas}`;
}

let reloj = null, k = 0;
function pasoDemo() {
  const N = DEMO.ucis.length;
  const b = coloca(DEMO.fens[k]);
  irradia(b, DEMO.ucis[k - 1]);
  const w = DEMO.w.slice(0, k + 1), p = w.map((v, i) => `${(i / N) * 100},${100 - v}`).join(' ');
  curva.innerHTML = `<line x1="0" x2="100" y1="50" y2="50"/><polygon points="0,100 ${p} ${(k / N) * 100},100"/><polyline points="${p}"/>`;
  pie.textContent = 'Morphy contra el duque de Brunswick, París, 1858';
  dato.textContent = k ? `${(k + 1) >> 1}${k % 2 ? '.' : '...'}${esp(DEMO.sans[k - 1])}  ·  blancas ${DEMO.w[k]} %` : 'Posición inicial';
}
function sigue() {
  if (document.hidden) { reloj = setTimeout(sigue, 1500); return; }
  pasoDemo();
  const fin = k === DEMO.ucis.length;
  k = fin ? 0 : k + 1;
  reloj = setTimeout(sigue, fin ? 5000 : 1500);
}

export function demo() {
  para();
  document.body.classList.remove('en-directo');
  if (quieto.matches) { k = 24; pasoDemo(); return; }
  k = 0; sigue();
}
export function para() { clearTimeout(reloj); reloj = null; }

let ultima = 0;
/** Posición en análisis. Se limita la frecuencia para que se pueda mirar. */
export function enDirecto(p, i) {
  const t = performance.now();
  if (t - ultima < (quieto.matches ? 4000 : 1400)) return;
  ultima = t;
  para();
  document.body.classList.add('en-directo');
  const b = coloca(i < p.plys.length ? p.plys[i].fen : p.fenFinal);
  irradia(b, p.plys[i - 1]?.uci);
  pie.textContent = `${p.jugadores[0]} – ${p.jugadores[1]}`;
  dato.textContent = i ? `Jugada ${(i + 1) >> 1}` : 'Posición inicial';
}
