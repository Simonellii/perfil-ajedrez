// Estadística del jugador. Todo se compara con lo que hicieron SUS RIVALES en las mismas partidas.
import { LEVE, ERROR, GRAVE, TIPOS, causaDerrota } from './jugadas.js';
import { NOMBRE_PIEZA } from './tablero.js';
import { agresividad } from './agresividad.js';

const suma = (v, f = x => x) => v.reduce((a, x) => a + f(x), 0);
const media = (v, f = x => x) => (v.length ? suma(v, f) / v.length : null);

// Cada métrica da, por partida y bando, [numerador, denominador]. mejor: -1 si menos es mejor.
const perdida = filtro => L => { let a = 0, n = 0; for (const m of L.movs) if (filtro(m)) { a += m.loss; n++; } return [a, n]; };
const tasa = (filtro, donde = () => true) => L => { let a = 0, n = 0; for (const m of L.movs) if (donde(m)) { n++; if (filtro(m)) a++; } return [a * 100, n]; };
const enJuego = m => m.wA > 10 && m.wA < 90;

export const METRICAS = [
  { id: 'apertura', g: 'Fases', n: 'Apertura (jugadas 1-12)', mejor: -1, min: 100, f: perdida(m => m.fase === 'apertura'), u: 'pérdida', bien: 'Sales bien de la apertura', mal: 'Pierdes terreno ya en la apertura' },
  { id: 'medio', g: 'Fases', n: 'Medio juego', mejor: -1, min: 100, f: perdida(m => m.fase === 'medio'), u: 'pérdida', bien: 'Manejas bien el medio juego', mal: 'El medio juego te cuesta' },
  { id: 'final', g: 'Fases', n: 'Finales', mejor: -1, min: 100, f: perdida(m => m.fase === 'final'), u: 'pérdida', bien: 'Juegas bien los finales', mal: 'Los finales son un punto débil' },
  { id: 'regalo', g: 'Táctica', n: 'No regalar piezas', mejor: -1, min: 300, f: tasa(m => m.tipo === 'regalo'), u: 'cada100', bien: 'Rara vez dejas piezas colgadas', mal: 'Dejas piezas colgadas con frecuencia' },
  { id: 'tactica', g: 'Táctica', n: 'Ver la táctica del rival', mejor: -1, min: 300, f: tasa(m => m.tipo === 'tactica' || m.tipo === 'matePermitido'), u: 'cada100', bien: 'Ves venir la táctica del rival', mal: 'Se te escapan las ideas tácticas del rival' },
  { id: 'ocasion', g: 'Táctica', n: 'Encontrar táctica propia', mejor: -1, min: 300, f: tasa(m => m.tipo === 'ocasion' || m.tipo === 'matePerdido'), u: 'cada100', bien: 'Encuentras tus ocasiones tácticas', mal: 'Dejas pasar ocasiones tácticas' },
  { id: 'castigo', g: 'Táctica', n: 'Castigar errores ajenos', mejor: 1, min: 30, f: tasa(m => m.castigo === 1, m => m.castigo !== null), u: '%', bien: 'Castigas los errores del rival', mal: 'Perdonas los errores del rival' },
  { id: 'posicional', g: 'Estrategia', n: 'Juego posicional', mejor: -1, min: 300, f: tasa(m => m.tipo === 'posicional' || m.tipo === 'apertura'), u: 'cada100', bien: 'Buen criterio posicional', mal: 'Errores de plan y de posición' },
  { id: 'cerradas', g: 'Estrategia', n: 'Posiciones cerradas', mejor: -1, min: 150, f: perdida(m => m.cerrada && m.fase !== 'final'), u: 'pérdida', bien: 'Te mueves bien en posiciones cerradas', mal: 'Te pierdes en posiciones cerradas' },
  { id: 'abiertas', g: 'Estrategia', n: 'Posiciones abiertas', mejor: -1, min: 150, f: perdida(m => m.abierta && m.fase === 'medio'), u: 'pérdida', bien: 'Te mueves bien en posiciones abiertas', mal: 'Sufres en posiciones abiertas' },
  { id: 'sindamas', g: 'Estrategia', n: 'Medio juego sin damas', mejor: -1, min: 120, f: perdida(m => m.sinDamas && m.fase === 'medio'), u: 'pérdida', bien: 'Te va bien sin damas', mal: 'Flojeas cuando se cambian las damas' },
  { id: 'opuestos', g: 'Estrategia', n: 'Enroques en lados opuestos', mejor: -1, min: 100, f: perdida(m => m.enroquesOpuestos), u: 'pérdida', bien: 'Te va bien en carreras de ataque', mal: 'Sufres con enroques opuestos' },
  { id: 'igualada', g: 'Carácter', n: 'Posiciones igualadas', mejor: -1, min: 200, f: perdida(m => m.wA >= 35 && m.wA <= 65 && m.n > 8), u: 'pérdida', bien: 'Juegas con solidez cuando todo está igualado', mal: 'Te tuerces en posiciones igualadas' },
  { id: 'conversion', g: 'Carácter', n: 'Rematar partidas ganadas', mejor: 1, min: 12, f: L => (L.max >= 80 ? [L.puntos * 100, 1] : [0, 0]), u: '%p', bien: 'Rematas bien las partidas ganadas', mal: 'Se te escapan partidas ganadas' },
  { id: 'defensa', g: 'Carácter', n: 'Salvar partidas perdidas', mejor: 1, min: 12, f: L => (L.min <= 20 ? [L.puntos * 100, 1] : [0, 0]), u: '%p', bien: 'Peleas y salvas partidas perdidas', mal: 'Casi nunca salvas una mala posición' },
  { id: 'trasError', g: 'Carácter', n: 'Calma tras un error propio', mejor: -1, min: 60, f: perdida(m => m.trasError), u: 'pérdida', bien: 'Te recompones tras un error', mal: 'Un error te lleva a otro' },
  { id: 'apuro', g: 'Reloj', n: 'Jugar con poco tiempo', mejor: -1, min: 60, f: perdida(m => m.frac !== null && m.frac < 0.15 && enJuego(m)), u: 'pérdida', bien: 'Aguantas bien los apuros de tiempo', mal: 'Con poco tiempo fallas más que tus rivales' },
  { id: 'sinprisa', g: 'Reloj', n: 'Jugar con tiempo de sobra', mejor: -1, min: 200, f: perdida(m => m.frac !== null && m.frac >= 0.4 && m.n > 8 && enJuego(m)), u: 'pérdida', bien: 'Aprovechas bien el tiempo disponible', mal: 'Fallas aunque tengas tiempo' },
];

function azar(semilla) { // mulberry32: mismo informe siempre con los mismos datos
  return () => { semilla = (semilla + 0x6D2B79F5) | 0; let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function mide(met, ps) {
  const datos = ps.map(p => [met.f(p.yo), met.f(p.rival)]);
  const razon = idx => {
    let a = 0, b = 0, c = 0, d = 0;
    for (const k of idx) { const [[x, y], [z, w]] = datos[k]; a += x; b += y; c += z; d += w; }
    return b && d ? [a / b, c / d, b, d] : null;
  };
  const todo = datos.map((_, k) => k), r = razon(todo);
  if (!r || r[2] < met.min || r[3] < met.min) return null;
  const rnd = azar(7), difs = [];
  for (let k = 0; k < 400; k++) {
    const q = razon(todo.map(() => Math.floor(rnd() * datos.length)));
    if (q) difs.push((q[0] - q[1]) * met.mejor);
  }
  const m = media(difs), se = Math.sqrt(media(difs, x => (x - m) ** 2));
  const dif = (r[0] - r[1]) * met.mejor;
  const z = se > 0 ? dif / se : 0;
  return { ...met, yo: r[0], rival: r[1], nYo: r[2], nRival: r[3], rel: r[1] ? (dif / r[1]) * 100 : 0, z,
    certeza: Math.abs(z) >= 2 ? 'clara' : Math.abs(z) >= 1.3 ? 'probable' : 'nula' };
}

const marcador = ps => {
  const v = ps.filter(p => p.yo.puntos === 1).length, t = ps.filter(p => p.yo.puntos === 0.5).length;
  return { n: ps.length, v, t, d: ps.length - v - t, pct: ps.length ? (100 * (v + t / 2)) / ps.length : null };
};
const agrupa = (v, f) => { const m = new Map(); for (const x of v) { const k = f(x); if (k === null || k === undefined) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const porTramos = (movs, f, tramos) => tramos.map(([nombre, a, b]) => { const v = movs.filter(m => { const x = f(m); return x !== null && x >= a && x < b; }); return { nombre, n: v.length, loss: media(v, m => m.loss), graves: v.length ? 100 * v.filter(m => m.loss >= ERROR).length / v.length : null }; });

export function creaPerfil(usuario, partidas) {
  const ps = [...partidas].sort((a, b) => a.ultimo - b.ultimo);
  const N = ps.length, R = { usuario, ps, N, total: marcador(ps) };
  const miosT = ps.flatMap(p => p.yo.movs), suyosT = ps.flatMap(p => p.rival.movs);
  const ambos = f => ({ yo: f(miosT, 'yo'), rival: f(suyosT, 'rival') });

  R.precision = { yo: media(ps, p => p.yo.acc), rival: media(ps, p => p.rival.acc) };
  R.graves = { yo: media(ps, p => p.yo.graves), rival: media(ps, p => p.rival.graves) };
  R.posiciones = suma(ps, p => p.plys.length + 1);
  const conElo = ps.filter(p => p.yo.elo && p.rival.elo);
  R.eloRival = media(conElo, p => p.rival.elo);
  R.ritmos = [...agrupa(ps, p => p.ritmo)].map(([ritmo, v]) => ({ ritmo, ...marcador(v), elo: v.at(-1).yo.elo, acc: media(v, p => p.yo.acc), accR: media(v, p => p.rival.acc) })).sort((a, b) => b.n - a.n);
  R.colores = [0, 1].map(c => { const v = ps.filter(p => p.color === c); return { c, ...marcador(v), acc: media(v, p => p.yo.acc), accR: media(v, p => p.rival.acc) }; });

  // --- fortalezas y debilidades
  R.metricas = METRICAS.map(m => mide(m, ps)).filter(Boolean);
  const orden = v => v.sort((a, b) => (b.certeza === 'clara') - (a.certeza === 'clara') || Math.abs(b.z) - Math.abs(a.z));
  R.fuertes = orden(R.metricas.filter(m => m.rel > 0 && m.certeza !== 'nula'));
  R.debiles = orden(R.metricas.filter(m => m.rel < 0 && m.certeza !== 'nula'));
  // Radar del resumen: lo que más os separa en cada sentido y, hasta ocho, las facetas básicas.
  const basicas = ['final', 'tactica', 'regalo', 'apertura', 'medio', 'ocasion', 'conversion', 'posicional', 'apuro', 'castigo', 'defensa'];
  const elegidas = new Set([...R.debiles.slice(0, 3), ...R.fuertes.slice(0, 3)].map(m => m.id));
  for (const id of basicas) if (elegidas.size < 8 && R.metricas.some(m => m.id === id)) elegidas.add(id);
  R.radar = R.metricas.filter(m => elegidas.has(m.id));

  // --- adónde van los puntos
  R.fugas = Object.entries(TIPOS).map(([id, nombre]) => {
    const g = movs => { const v = movs.filter(m => m.tipo === id); return { n: v.length / N, coste: suma(v, m => m.loss) / N }; };
    return { id, nombre, ...ambos(g) };
  }).sort((a, b) => b.yo.coste - a.yo.coste);
  R.fugaTotal = ambos(movs => suma(movs, m => m.loss) / N);
  R.fugaMenor = ambos(movs => suma(movs.filter(m => m.loss < ERROR), m => m.loss) / N);
  const cuenta = (tipos, campo) => {
    const a = agrupa(miosT.filter(m => tipos.includes(m.tipo)), m => m[campo]), b = agrupa(suyosT.filter(m => tipos.includes(m.tipo)), m => m[campo]);
    return [...new Set([...a.keys(), ...b.keys()])].map(id => ({ id, yo: a.get(id)?.length ?? 0, rival: b.get(id)?.length ?? 0 })).sort((x, y) => y.yo - x.yo);
  };
  R.motivosSufridos = cuenta(['tactica'], 'motivo');
  R.motivosPerdidos = cuenta(['ocasion'], 'motivo');
  R.regalos = cuenta(['regalo'], 'motivo');
  R.colgadas = cuenta(['regalo'], 'colgada');
  R.verdugos = cuenta(['tactica'], 'verdugo');
  R.piezas = ['p', 'n', 'b', 'r', 'q', 'k'].map(id => ({ id, nombre: NOMBRE_PIEZA[id], ...ambos(movs => { const v = movs.filter(m => m.pieza === id && m.n > 6); return { n: v.length, loss: media(v, m => m.loss) }; }) }));
  R.mapa = new Array(64).fill(0);
  for (const p of ps) for (const m of p.yo.movs) if (m.tipo === 'regalo') R.mapa[p.color ? 63 - m.casilla : m.casilla]++;

  // --- partida media
  R.curva = [];
  for (let n = 0; n <= 60; n += 2) {
    const v = ps.filter(p => p.yo.w.length > n * 2);
    if (v.length < Math.max(8, N * 0.3)) break;
    R.curva.push({ x: n, y: media(v, p => p.yo.w[n * 2]), n: v.length });
  }
  R.finales = [...new Set(ps.map(p => p.final).filter(Boolean))].map(t => {
    const v = ps.filter(p => p.final === t), g = movs => { const w = movs.filter(m => m.tipoFinal === t); return { n: w.length, loss: media(w, m => m.loss) }; };
    const entrada = media(v, p => p.yo.movs.find(m => m.fase === 'final')?.wA ?? 50);
    return { tipo: t, ...marcador(v), entrada, ...ambos(g) };
  }).sort((a, b) => b.n - a.n);

  // --- derrotas
  const derrotas = ps.filter(p => p.yo.puntos === 0);
  const cs = agrupa(derrotas, causaDerrota);
  R.causas = [
    ['ganada', 'Tenías la partida ganada y se escapó'], ['tiempo', 'Por tiempo, con posición jugable'], ['apertura', 'Ya estabas mal en la jugada 15'],
    ['error', 'Un solo error grave la decidió'], ['poco', 'Te superaron poco a poco'],
  ].map(([id, nombre]) => ({ id, nombre, n: cs.get(id)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  const FIN = { checkmated: 'mate', resigned: 'abandono', timeout: 'tiempo', abandoned: 'desconexión' };
  const comoAcaba = (v, quien) => [...agrupa(v, p => FIN[p.motivoFin[quien(p)]] ?? 'otro')].map(([id, x]) => ({ id, n: x.length })).sort((a, b) => b.n - a.n);
  R.finVictorias = comoAcaba(ps.filter(p => p.yo.puntos === 1), p => 1 - p.color);
  R.finDerrotas = comoAcaba(derrotas, p => p.color);
  R.ganadas = { n: ps.filter(p => p.yo.max >= 80).length, v: ps.filter(p => p.yo.max >= 80 && p.yo.puntos === 1).length };
  R.perdidas = { n: ps.filter(p => p.yo.min <= 20).length, s: ps.filter(p => p.yo.min <= 20 && p.yo.puntos > 0).length };
  R.rendidasPronto = derrotas.filter(p => p.motivoFin[p.color] === 'resigned' && p.yo.w.at(-1) >= 25).length;

  // --- aperturas
  R.aperturas = [0, 1].map(c => [...agrupa(ps.filter(p => p.color === c), p => p.familia)].map(([familia, v]) => ({
    familia, ...marcador(v), salida: media(v.filter(p => p.yo.salidaApertura !== null), p => p.yo.salidaApertura),
    loss: media(v.flatMap(p => p.yo.movs.filter(m => m.fase === 'apertura')), m => m.loss),
    variantes: [...agrupa(v, p => p.apertura)].map(([n, x]) => ({ n, c: x.length })).sort((a, b) => b.c - a.c).slice(0, 3),
  })).sort((a, b) => b.n - a.n));
  const pos = new Map();
  for (const p of ps) for (const m of p.yo.movs) {
    if (m.n > 15) break;
    const k = p.plys[m.i].fen.split(' ').slice(0, 4).join(' ');
    if (!pos.has(k)) pos.set(k, { fen: p.plys[m.i].fen, color: p.color, veces: 0, malas: [] });
    const q = pos.get(k);
    q.veces++;
    if (m.loss >= LEVE) q.malas.push({ p, m });
  }
  R.repetidos = [...pos.values()].filter(q => q.malas.length >= 2)
    .map(q => ({ ...q, coste: suma(q.malas, x => x.m.loss), jugadas: [...agrupa(q.malas, x => x.m.san)].map(([san, v]) => ({ san, n: v.length, uci: v[0].m.uci })).sort((a, b) => b.n - a.n) }))
    .sort((a, b) => b.coste - a.coste).slice(0, 6);

  // --- reloj
  const conReloj = ps.filter(p => p.base && p.yo.movs.some(m => m.seg !== null));
  if (conReloj.length >= 10) {
    const mio = conReloj.flatMap(p => p.yo.movs), suyo = conReloj.flatMap(p => p.rival.movs);
    const trFrac = [['más del 60 %', 0.6, 99], ['40-60 %', 0.4, 0.6], ['20-40 %', 0.2, 0.4], ['10-20 %', 0.1, 0.2], ['menos del 10 %', -1, 0.1]];
    const trSeg = [['menos de 1 s', 0, 1], ['1-3 s', 1, 3], ['3-6 s', 3, 6], ['6-12 s', 6, 12], ['12-25 s', 12, 25], ['25 s o más', 25, 1e9]];
    const valida = v => v.filter(m => m.n > 8 && enJuego(m));
    const curva = [];
    for (let n = 1; n <= 60; n += 3) {
      const v = conReloj.map(p => [p.yo.movs[n - 1]?.frac, p.rival.movs[n - 1]?.frac]).filter(([a, b]) => a != null && b != null);
      if (v.length < Math.max(8, conReloj.length * 0.3)) break;
      curva.push({ x: n, yo: 100 * media(v, x => x[0]), rival: 100 * media(v, x => x[1]), n: v.length });
    }
    const t = v => media(v.filter(m => m.seg !== null), m => m.seg);
    const errores = valida(mio).filter(m => m.loss >= GRAVE && m.seg !== null);
    R.reloj = {
      n: conReloj.length, curva,
      restante: { yo: porTramos(valida(mio), m => m.frac, trFrac), rival: porTramos(valida(suyo), m => m.frac, trFrac) },
      pensado: { yo: porTramos(valida(mio), m => m.seg, trSeg), rival: porTramos(valida(suyo), m => m.seg, trSeg) },
      medio: { yo: t(mio), rival: t(suyo) },
      fases: ['apertura', 'medio', 'final'].map(f => ({ f, yo: t(mio.filter(m => m.fase === f)), rival: t(suyo.filter(m => m.fase === f)) })),
      apuros: { yo: 100 * conReloj.filter(p => p.yo.movs.some(m => m.frac !== null && m.frac < 0.1)).length / conReloj.length, rival: 100 * conReloj.filter(p => p.rival.movs.some(m => m.frac !== null && m.frac < 0.1)).length / conReloj.length },
      porTiempo: { yo: derrotas.filter(p => p.motivoFin[p.color] === 'timeout').length, rival: ps.filter(p => p.motivoFin[1 - p.color] === 'timeout').length },
      impulsivos: errores.length ? { pct: 100 * errores.filter(m => m.seg < 3 && m.frac >= 0.3).length / errores.length, n: errores.filter(m => m.seg < 3 && m.frac >= 0.3).length, total: errores.length } : null,
    };
  }

  // --- sesiones, rachas, horario, rivales
  let ant = null, k = 0;
  const conHora = ps.filter(p => p.hayHora && p.ritmo !== 'daily');
  for (const p of conHora) {
    const sigue = ant && p.inicio - ant.ultimo < 2700 && p.inicio >= ant.inicio;
    k = sigue ? k + 1 : 1;
    p.enSesion = k; p.previa = sigue ? ant.yo.puntos : null;
    ant = p;
  }
  const bloque = (nombre, v) => ({ nombre, ...marcador(v), acc: media(v, p => p.yo.acc), accR: media(v, p => p.rival.acc) });
  R.racha = [bloque('Primera de la sesión', conHora.filter(p => p.enSesion === 1)), bloque('Justo tras ganar', conHora.filter(p => p.previa === 1)), bloque('Justo tras perder', conHora.filter(p => p.previa === 0))];
  R.sesion = [['Partidas 1-3', 1, 3], ['Partidas 4-6', 4, 6], ['Partidas 7-10', 7, 10], ['De la 11 en adelante', 11, 1e9]].map(([n, a, b]) => bloque(n, conHora.filter(p => p.enSesion >= a && p.enSesion <= b))).filter(x => x.n);
  const hora = p => new Date(p.inicio * 1000).getHours();
  R.horas = [['Madrugada (0-7 h)', 0, 7], ['Mañana (7-13 h)', 7, 13], ['Tarde (13-20 h)', 13, 20], ['Noche (20-24 h)', 20, 24]].map(([n, a, b]) => bloque(n, conHora.filter(p => hora(p) >= a && hora(p) < b))).filter(x => x.n);
  const esp = p => 100 / (1 + 10 ** ((p.rival.elo - p.yo.elo) / 400));
  R.rivales = [['Mucho más flojos (−100 o más)', -9999, -100], ['Algo más flojos', -100, -25], ['De tu nivel (±25)', -25, 26], ['Algo más fuertes', 26, 101], ['Mucho más fuertes (+100)', 101, 9999]]
    .map(([n, a, b]) => { const v = conElo.filter(p => p.rival.elo - p.yo.elo >= a && p.rival.elo - p.yo.elo < b); return { ...bloque(n, v), esperado: media(v, esp) }; }).filter(x => x.n);

  // --- estilo
  const porc = f => ambos(movs => 100 * movs.filter(f).length / movs.length);
  const ladosDe = q => ps.map(p => p[q]);
  const L = f => ({ yo: f(ladosDe('yo')), rival: f(ladosDe('rival')) });
  const sd = v => { const m = media(v); return Math.sqrt(media(v, x => (x - m) ** 2)); };
  const fuera = m => m.n > 10;
  R.estilo = [
    { id: 'avance', n: 'Jugadas en campo rival', u: '%', dec: 1, ...ambos(movs => { const v = movs.filter(fuera); return 100 * v.filter(m => m.avance).length / v.length; }), mas: 'juegas más adelantado', menos: 'juegas más replegado' },
    { id: 'jaques', n: 'Jaques', u: '% de jugadas', dec: 1, ...porc(m => m.jaque), mas: 'buscas más al rey', menos: 'buscas menos al rey' },
    { id: 'capturas', n: 'Capturas', u: '% de jugadas', dec: 1, ...porc(m => m.captura), mas: 'simplificas más', menos: 'mantienes más la tensión' },
    { id: 'sacrificios', n: 'Sacrificios correctos', u: 'cada 100 partidas', dec: 0, ...L(v => 100 * v.filter(l => l.movs.some(m => m.sacrificio)).length / v.length), mas: 'ofreces más material', menos: 'ofreces menos material' },
    { id: 'peones', n: 'Jugadas de peón', u: '% de jugadas', dec: 1, ...porc(m => m.pieza === 'p'), mas: 'mueves más los peones', menos: 'mueves menos los peones' },
    { id: 'dama', n: 'Dama fuera antes de la jugada 7', u: '% de partidas', dec: 0, ...L(v => 100 * v.filter(l => l.movs.some(m => m.pieza === 'q' && m.n < 7)).length / v.length), mas: 'sacas antes la dama', menos: 'esperas más para sacar la dama' },
    { id: 'enroque', n: 'Partidas en las que se enroca', u: '%', dec: 0, ...L(v => 100 * v.filter(l => l.enroque).length / v.length), mas: 'proteges más al rey', menos: 'dejas más al rey en el centro' },
    { id: 'enroqueN', n: 'Jugada media del enroque', u: '', dec: 1, ...L(v => media(v.filter(l => l.enroque), l => l.enroque.n) ?? 0), mas: 'te enrocas más tarde', menos: 'te enrocas antes' },
    { id: 'largo', n: 'Enroques largos', u: '% de los enroques', dec: 0, ...L(v => { const e = v.filter(l => l.enroque); return e.length ? 100 * e.filter(l => !l.enroque.corto).length / e.length : 0; }), mas: 'te gusta más el enroque largo', menos: 'prefieres el enroque corto' },
    { id: 'regular', n: 'Irregularidad (variación de la precisión)', u: 'puntos', dec: 1, ...L(v => sd(v.map(l => l.acc))), mas: 'eres más irregular', menos: 'eres más regular' },
  ];
  R.longitud = media(ps, p => p.plys.length / 2);

  // --- evolución: se mide por la diferencia con los rivales para descontar la dificultad
  const vent = Math.max(5, Math.round(N / 8));
  R.evolucion = ps.map((p, i) => { const v = ps.slice(Math.max(0, i - vent + 1), i + 1); return { x: i + 1, yo: media(v, q => q.yo.acc), rival: media(v, q => q.rival.acc), p }; }).slice(vent - 1);
  R.ventana = vent;
  const mitad = Math.floor(N / 2), A = ps.slice(0, mitad), B = ps.slice(mitad), dd = v => v.map(p => p.yo.acc - p.rival.acc);
  const se = Math.sqrt(sd(dd(A)) ** 2 / A.length + sd(dd(B)) ** 2 / B.length);
  R.tendencia = { dif: media(dd(B)) - media(dd(A)), z: se ? (media(dd(B)) - media(dd(A))) / se : 0, a: media(A, p => p.yo.acc), b: media(B, p => p.yo.acc) };

  // --- ejercicios a partir de tus errores
  R.ejercicios = ps.flatMap(p => p.yo.movs.filter(m => m.loss >= 15 && m.wA >= 30 && m.n > 4 && m.mejor).map(m => ({ p, m })))
    .sort((a, b) => b.m.loss - a.m.loss);

  R.agresividad = agresividad(ps);
  R.plan = creaPlan(R);
  R.retrato = creaRetrato(R);
  return R;
}

// ---------- Textos ----------
const f1 = x => x.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const f0 = x => Math.round(x).toLocaleString('es-ES');

export function explica(m) {
  const por = { 'pérdida': ['puntos de victoria perdidos por jugada', f1], cada100: ['errores cada 100 jugadas', f1], '%': ['% de las veces', f0], '%p': ['% de los puntos', f0] }[m.u];
  const una = x => (m.u === 'pérdida' || m.u === 'cada100' ? x.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : f0(x));
  return por[0].startsWith('%') ? `${una(m.yo)} ${por[0]}, frente al ${una(m.rival)} % de tus rivales` : `${una(m.yo)} ${por[0]}, frente a ${una(m.rival)} de tus rivales`;
}

const CONSEJO = {
  apertura: ['Arregla tus aperturas', 'Elige una apertura con blancas y una defensa contra 1.e4 y otra contra 1.d4, y no cambies en un mes. Tras cada partida mira solo la primera jugada en la que te saliste de lo bueno. Empieza por las posiciones de la sección «Errores que repites».'],
  medio: ['Estructura tu medio juego', 'Antes de mover pregúntate: ¿cuál es mi peor pieza?, ¿qué quiere el rival? Analiza sin motor dos partidas perdidas por semana y compara después tus conclusiones con las de Stockfish.'],
  final: ['Estudia finales básicos', 'Domina, por este orden: rey y peón (oposición), torre y peón (posiciones de Lucena y Philidor) y actividad del rey. Quince minutos tres días por semana bastan. Al llegar al final, reserva algo de reloj.'],
  regalo: ['Deja de regalar piezas', 'Rutina antes de soltar cada jugada: mira todos los jaques, capturas y amenazas que tendrá el rival después. Practica problemas de «pieza colgada» durante diez minutos al día y procura jugar ritmos con más tiempo mientras fijas el hábito.'],
  tactica: ['Piensa en la respuesta del rival', 'Después de elegir tu jugada, busca la réplica más molesta del rival y calcúlala una jugada más. Resuelve problemas desde el bando que defiende.'],
  ocasion: ['Afina tu olfato táctico', 'Veinte problemas de táctica al día, despacio y sin adivinar. Cuando el rival mueva, comprueba siempre primero qué ha dejado sin defender.'],
  castigo: ['Castiga los errores del rival', 'Cada jugada rival merece la pregunta «¿qué ha dejado de defender?». Si una jugada te sorprende, dedícale el doble de tiempo: suele ser un error o una amenaza.'],
  posicional: ['Mejora tu criterio posicional', 'Trabaja estructuras de peones, casillas débiles y cambios favorables. Repasa partidas comentadas con tus mismas aperturas para ver los planes típicos.'],
  cerradas: ['Aprende a jugar posiciones cerradas', 'Busca la ruptura de peones antes de mover piezas y lleva las piezas hacia el lado donde vas a romper. Los caballos suelen valer más que los alfiles.'],
  abiertas: ['Mejora en posiciones abiertas', 'Desarrollo y seguridad del rey por delante del material. Ocupa pronto las columnas abiertas y no dejes piezas sin defender.'],
  sindamas: ['Juega mejor sin damas', 'Cuando se cambian las damas, activa el rey y piensa en debilidades de peones. Antes de cambiarlas, decide si el final te conviene.'],
  opuestos: ['Entrena los ataques con enroques opuestos', 'Cuenta tiempos: gana quien abre líneas primero. No muevas peones delante de tu rey sin necesidad.'],
  igualada: ['Gana solidez en posiciones igualadas', 'Cuando no pase nada, mejora tu peor pieza en lugar de forzar. Fija un plan de tres jugadas y revísalo al terminarlo.'],
  conversion: ['Remata las partidas ganadas', 'Con ventaja: cambia piezas, no peones; corta el contrajuego antes de ganar más material; y gasta tiempo, porque es donde más rinde. Practica contra el motor tus propias posiciones ganadas.'],
  defensa: ['Aprende a defender', 'En mala posición no esperes: complica, crea amenazas y conserva las piezas activas. No abandones mientras quede juego.'],
  trasError: ['Corta la cadena de errores', 'Tras un error, para diez segundos y evalúa la posición como si acabaras de sentarte. Lo anterior ya no cuenta.'],
  apuro: ['Evita llegar sin tiempo', 'Márcate un control: en la jugada 20 debe quedarte al menos la mitad del reloj. Juega con incremento y decide antes las jugadas naturales.'],
  sinprisa: ['Usa el tiempo que tienes', 'Te sobran segundos cuando fallas. Localiza los momentos críticos (capturas, cambios de estructura, jaques) e invierte ahí el tiempo.'],
};
const EJ = { regalo: ['regalo'], tactica: ['tactica', 'matePermitido'], ocasion: ['ocasion', 'matePerdido'], castigo: ['ocasion', 'matePerdido'], posicional: ['posicional', 'apertura'] };

function creaPlan(R) {
  // Prioridad: evidencia de que vas peor que tus rivales; si no llega a tres, lo que más puntos te cuesta.
  const plan = R.debiles.filter(m => CONSEJO[m.id]).slice(0, 3).map(m => ({ id: m.id, porque: `${m.mal}: ${explica(m)}${m.certeza === 'probable' ? ' (indicio, no seguro)' : ''}.` }));
  const mapa = { regalo: 'regalo', tactica: 'tactica', matePermitido: 'tactica', ocasion: 'ocasion', matePerdido: 'ocasion', apertura: 'apertura', posicional: 'posicional', final: 'final' };
  for (const f of R.fugas) {
    if (plan.length >= 3) break;
    const id = mapa[f.id];
    if (!f.yo.n || plan.some(p => p.id === id)) continue;
    const fuerte = R.fuertes.some(m => m.id === id);
    plan.push({ id, porque: `${fuerte ? 'Aquí ya vas mejor que tus rivales, pero sigue siendo' : 'No hay una diferencia segura con tus rivales, pero es'} de lo que más te cuesta: «${f.nombre.toLowerCase()}» te quita ${f1(f.yo.coste)} puntos de probabilidad de victoria por partida.` });
  }
  return plan.map(p => ({ ...p, titulo: CONSEJO[p.id][0], que: CONSEJO[p.id][1], tipos: EJ[p.id] ?? null, fase: ['apertura', 'medio', 'final'].includes(p.id) ? p.id : null }));
}

function creaRetrato(R) {
  const A = R.agresividad, tipo = A ? A.estilo : 'Tu perfil';
  const corto = { apertura: 'las aperturas', medio: 'el medio juego', final: 'los finales', regalo: 'no perder piezas', tactica: 'la prevención táctica', ocasion: 'la táctica propia', castigo: 'castigar errores', posicional: 'la estrategia', cerradas: 'las posiciones cerradas', abiertas: 'las posiciones abiertas', sindamas: 'el juego sin damas', opuestos: 'los enroques opuestos', igualada: 'las posiciones igualadas', conversion: 'rematar', defensa: 'la defensa', trasError: 'la calma tras fallar', apuro: 'los apuros de tiempo', sinprisa: 'las decisiones con tiempo' };
  const f = R.fuertes[0], d = R.debiles[0];
  const titulo = tipo + (f ? `, fuerte en ${corto[f.id]}` : '') + (d ? `${f ? ' y' : ','} con margen de mejora en ${corto[d.id]}` : '');

  const t = [], dif = R.precision.yo - R.precision.rival;
  t.push(`Tu precisión media es del ${f1(R.precision.yo)} %, ${Math.abs(dif) < 0.5 ? 'prácticamente la misma que la de tus rivales' : `${f1(Math.abs(dif))} puntos ${dif > 0 ? 'por encima' : 'por debajo'} de la de tus rivales`} (${f1(R.precision.rival)} %), y has sumado el ${f0(R.total.pct)} % de los puntos.`);
  if (A) {
    const r = [...A.filas].sort((x, y) => Math.abs(y.z) - Math.abs(x.z))[0];
    t.push(`Frente a jugadores de tu Elo, atacas con las piezas más que el ${A.ataque} % y juegas posiciones más afiladas que el ${A.filo} %. Lo que más te distingue: ${r.n.charAt(0).toLowerCase() + r.n.slice(1)} (${f1(r.valor)} ${r.u}; lo normal es ${f1(r.esp)}).`);
  }
  if (f) t.push(`Tu mejor baza: ${f.bien.toLowerCase()} (${explica(f)}).`);
  if (d) t.push(`Lo que más te frena: ${d.mal.toLowerCase()} (${explica(d)}).`);
  if (!f && !d) t.push('Con estas partidas no hay ninguna faceta en la que te separes con claridad de tus rivales. Añade más partidas para afinar.');
  const c = R.causas[0], nd = R.total.d;
  if (nd >= 5 && c.n) t.push(`De tus ${nd} derrotas, la causa más repetida (${c.n}) es esta: ${c.nombre.charAt(0).toLowerCase() + c.nombre.slice(1)}.`);
  return { titulo, texto: t };
}

/** Resumen en texto plano, pensado para guardarlo o pasárselo a un entrenador o a una IA. */
export function resumenTexto(R) {
  const l = [`Perfil de ajedrez de ${R.usuario} (${R.N} partidas; todo comparado con sus rivales en esas mismas partidas)`, R.retrato.titulo, ...R.retrato.texto, '', 'MÉTRICAS (yo / rivales / diferencia relativa / certeza)'];
  for (const m of R.metricas) l.push(`- ${m.n}: ${explica(m)}; ${m.rel >= 0 ? '+' : ''}${f0(m.rel)} % ${m.rel >= 0 ? 'mejor' : 'peor'}; diferencia ${m.certeza === 'nula' ? 'no concluyente' : m.certeza}`);
  if (R.agresividad) l.push('', `AGRESIVIDAD ENTRE JUGADORES DE SU ELO: ataque directo, percentil ${R.agresividad.ataque}; juego afilado, percentil ${R.agresividad.filo}`, ...R.agresividad.filas.map(f => `- ${f.n}: ${f1(f.valor)} ${f.u} (lo normal: ${f1(f.esp)})`));
  l.push('', 'PUNTOS DE VICTORIA PERDIDOS POR PARTIDA SEGÚN EL TIPO DE ERROR');
  for (const x of R.fugas) l.push(`- ${x.nombre}: ${f1(x.yo.coste)} (rivales ${f1(x.rival.coste)})`);
  l.push('', 'CAUSAS DE LAS DERROTAS', ...R.causas.map(c => `- ${c.nombre}: ${c.n}`));
  R.aperturas.forEach((v, c) => l.push('', `APERTURAS CON ${c ? 'NEGRAS' : 'BLANCAS'}`, ...v.slice(0, 8).map(a => `- ${a.familia}: ${a.n} partidas, ${f0(a.pct)} % de los puntos${a.salida !== null ? `, probabilidad de victoria en la jugada 12: ${f0(a.salida)} %` : ''}`)));
  l.push('', 'PLAN', ...R.plan.map((p, i) => `${i + 1}. ${p.titulo}. ${p.porque}`));
  return l.join('\n');
}
