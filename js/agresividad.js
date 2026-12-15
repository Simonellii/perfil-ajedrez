// Agresividad, medida en dos ejes. En la muestra de referencia son casi independientes (r = -0,29):
//  - ataque: piezas hacia el rey, campo rival, jaques, sacrificios
//  - filo: posiciones de doble filo (peones contra el rey, enroques opuestos, damas en el tablero)
// Se compara con una muestra de jugadores del mismo Elo y ritmo. El filo lo comparten los dos bandos de una
// partida, así que frente al propio rival no se vería.
import { leerFEN, aplicar, ataques, casilla, cambio, valor, esBlanca } from './tablero.js';
import { REFERENCIA } from './referencia.js';

export const RASGOS = [
  { id: 'presion', g: 'ataque', n: 'Piezas apuntando al rey rival', u: 'piezas de media' },
  { id: 'avance', g: 'ataque', n: 'Jugadas en campo rival', u: '% de jugadas' },
  { id: 'jaques', g: 'ataque', n: 'Jaques', u: '% de jugadas' },
  { id: 'asalto', g: 'filo', n: 'Peones lanzados contra el rey rival', u: '% de jugadas' },
  { id: 'sacrificio', g: 'ataque', n: 'Material ofrecido junto al rey rival', u: 'cada 100 partidas' },
  { id: 'opuestos', g: 'filo', n: 'Enroques en lados opuestos', u: '% de partidas' },
  { id: 'damas', g: 'filo', n: 'Damas aún en el tablero en la jugada 20', u: '% de partidas' },
];

/** Rasgos de una partida para un bando (0 blancas, 1 negras). Solo se miran las jugadas 6-40 antes del final. */
export function rasgosPartida(p, color) {
  const blanco = color === 0, r = { jug: 0, presion: 0, avance: 0, jaques: 0, asalto: 0, sacrificio: 0, opuestos: 0, damas: null };
  let lado = [null, null];
  for (let i = 0; i < p.plys.length; i++) {
    const m = p.plys[i], n = (i >> 1) + 1;
    if (/^O-O/.test(m.san)) lado[i % 2] = m.san.startsWith('O-O-O') ? 'L' : 'C';
    if (n === 20 && i % 2 === 0) { const t = m.fen.split(' ')[0]; r.damas = /q/.test(t) && /Q/.test(t) ? 1 : 0; }
    if (i % 2 !== color || n < 6 || n > 40) continue;
    const b = leerFEN(m.fen);
    if (b.filter(x => x && !'pPkK'.includes(x)).length <= 6) break;
    const b2 = aplicar(b, m.uci), rey = b2.indexOf(blanco ? 'k' : 'K'), d = casilla(m.uci.slice(2, 4));
    const zona = s => Math.abs((s >> 3) - (rey >> 3)) <= 1 && Math.abs((s % 8) - (rey % 8)) <= 1;
    r.jug++;
    for (let s = 0; s < 64; s++) if (b2[s] && esBlanca(b2[s]) === blanco && !'pPkK'.includes(b2[s]) && ataques(b2, s).some(zona)) r.presion++;
    const fila = blanco ? 8 - (d >> 3) : (d >> 3) + 1; // 1-8 vista desde quien mueve
    if (fila >= 5) r.avance++;
    if (/[+#]/.test(m.san)) r.jaques++;
    const reyEnCasa = (rey >> 3) === (blanco ? 0 : 7), flanco = rey % 8 <= 2 || rey % 8 >= 5;
    if (m.pieza === 'p' && fila >= 4 && reyEnCasa && flanco && Math.abs((d % 8) - (rey % 8)) <= 1) r.asalto++;
    if (m.pieza !== 'p' && m.pieza !== 'k' && (zona(d) || /\+/.test(m.san)) && cambio(b2, d, !blanco) - valor(b[d]) >= 2) r.sacrificio++;
  }
  r.opuestos = lado[0] && lado[1] && lado[0] !== lado[1] ? 1 : 0;
  return r;
}

/** Media de cada rasgo en un grupo de partidas [{p, color}]. */
export function resumeRasgos(v) {
  const R = v.map(x => rasgosPartida(x.p, x.color)), s = k => R.reduce((a, r) => a + (r[k] ?? 0), 0), J = Math.max(1, s('jug'));
  const largas = R.filter(r => r.damas !== null).length;
  return { presion: s('presion') / J, avance: 100 * s('avance') / J, jaques: 100 * s('jaques') / J, asalto: 100 * s('asalto') / J,
    sacrificio: 100 * s('sacrificio') / R.length, opuestos: 100 * s('opuestos') / R.length, damas: largas ? 100 * s('damas') / largas : null };
}

const RITMOS = ['bullet', 'blitz', 'rapid'];
export const eloDe = v => v.reduce((a, x) => a + x.p.elo[x.color], 0) / v.length;
/** Lo esperable en alguien de ese Elo y ritmo. */
const interpola = (v, elo, ref) => {
  const { nodos } = ref, e = Math.max(nodos[0], Math.min(nodos.at(-1), Math.max(ref.eloMin, Math.min(ref.eloMax, elo))));
  const i = Math.min(nodos.length - 2, Math.floor((e - nodos[0]) / (nodos[1] - nodos[0]))), f = (e - nodos[i]) / (nodos[i + 1] - nodos[i]);
  return v[i] * (1 - f) + v[i + 1] * f;
};
export const esperado = (c, ritmo, elo, ref) => Math.max(0, interpola(c.media, elo, ref) + c.ritmo[ritmo]);
export const desvio = (c, elo, ref) => interpola(c.sd, elo, ref);

export function puntua(v, ref = REFERENCIA) {
  const u = v.filter(x => RITMOS.includes(x.p.ritmo) && x.p.elo[x.color]);
  if (u.length < 10) return null;
  const med = resumeRasgos(u), elo = eloDe(u), filas = [];
  for (const t of RASGOS) {
    const c = ref.rasgos[t.id];
    if (med[t.id] === null) continue;
    const esp = u.reduce((a, x) => a + esperado(c, x.p.ritmo, elo, ref), 0) / u.length;
    filas.push({ ...t, valor: med[t.id], esp, z: Math.max(-3, Math.min(3, (med[t.id] - esp) / desvio(c, elo, ref))) });
  }
  const eje = g => { const f = filas.filter(x => x.g === g); return f.reduce((a, x) => a + x.z, 0) / f.length; };
  return { filas, bruto: { ataque: eje('ataque'), filo: eje('filo') }, n: u.length, elo, fuera: elo < ref.eloMin || elo > ref.eloMax };
}

const acota = x => Math.max(1, Math.min(99, Math.round(x)));
const percentil = (q, x) => {
  if (x <= q[0]) return 1;
  for (let i = 1; i < q.length; i++) if (x < q[i]) return (100 * (i - 1 + (x - q[i - 1]) / (q[i] - q[i - 1]))) / (q.length - 1);
  return 99;
};
const normal = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };

export function agresividad(ps) {
  const r = puntua(ps.map(p => ({ p, color: p.color })));
  if (!r) return null;
  const a = r.ataque = acota(percentil(REFERENCIA.cuantiles.ataque, r.bruto.ataque));
  const f = r.filo = acota(percentil(REFERENCIA.cuantiles.filo, r.bruto.filo));
  r.filas.forEach(x => { x.pct = acota(100 * normal(x.z)); });
  const muy = x => (x >= 85 ? 'muy ' : '');
  r.estilo = a >= 65 && f >= 65 ? `Estilo ${a >= 80 && f >= 80 ? 'muy ' : ''}agresivo` : a >= 65 ? `Estilo ${muy(a)}atacante` : f >= 65 ? `Estilo ${muy(f)}afilado`
    : a <= 35 && f <= 35 ? 'Estilo prudente' : 'Estilo equilibrado';
  return r;
}
