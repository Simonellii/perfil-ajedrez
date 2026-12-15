// Obtención de partidas: API pública de chess.com o archivo PGN.
import { Chess } from '../lib/chess.js';

const API = 'https://api.chess.com/pub/player/';

async function pide(url, senal) {
  for (let k = 0; ; k++) {
    let r;
    try { r = await fetch(url, { signal: senal }); }
    catch (e) {
      if (senal?.aborted) throw e;
      throw new Error('No he podido conectar con chess.com. Comprueba tu conexión y vuelve a intentarlo.');
    }
    if (r.ok) return r.json();
    if (r.status === 404 || r.status === 410) throw new Error('Ese usuario no existe en chess.com. Revisa cómo está escrito.');
    if (r.status !== 429 || k >= 4) throw new Error(`chess.com ha respondido con un error (${r.status}). Prueba dentro de un rato.`);
    await new Promise(s => setTimeout(s, 1500 * (k + 1)));
  }
}

export async function descarga(usuario, { cuantas, ritmos, avance, senal }) {
  const nombre = encodeURIComponent(usuario.trim().toLowerCase());
  const { archives } = await pide(`${API}${nombre}/games/archives`, senal);
  const res = [];
  for (const url of archives.reverse()) {
    if (res.length >= cuantas) break;
    const { games } = await pide(url, senal);
    for (const g of games.reverse()) {
      if (res.length >= cuantas) break;
      if (g.rules !== 'chess' || !ritmos.includes(g.time_class) || !g.pgn) continue;
      const p = leePGN(g.pgn, usuario, { id: g.uuid || g.url, url: g.url, ritmo: g.time_class, fin: g.end_time, elo: [g.white.rating, g.black.rating], motivoFin: [g.white.result, g.black.result] });
      if (p) res.push(p);
    }
    avance(res.length);
    await new Promise(s => setTimeout(s));
  }
  return res;
}

export const separaPGN = texto => texto.replace(/\r/g, '').split(/\n(?=\[Event )/).map(s => s.trim()).filter(s => s.startsWith('['));

export async function importaPGN(texto, usuario, { cuantas, avance }) {
  const res = [], trozos = separaPGN(texto);
  if (!trozos.length) throw new Error('No encuentro partidas en ese PGN.');
  for (let k = 0; k < trozos.length && res.length < cuantas; k++) {
    const p = leePGN(trozos[k], usuario, {});
    if (p) res.push(p);
    if (k % 10 === 0) { avance(res.length); await new Promise(s => setTimeout(s)); }
  }
  if (!res.length) throw new Error(`El PGN tiene ${trozos.length} partidas, pero en ninguna juega «${usuario}» (o son demasiado cortas). El nombre debe coincidir con el del PGN.`);
  return res;
}

function ritmoDe(tc) {
  const [b, i] = tc.split('+').map(Number);
  if (tc.includes('/') || !b) return 'daily';
  const t = b + 40 * (i || 0);
  return t < 180 ? 'bullet' : t < 600 ? 'blitz' : 'rapid';
}

export function leePGN(pgn, usuario, meta) {
  const h = {};
  for (const m of pgn.matchAll(/^\[(\w+) "(.*)"\]\s*$/gm)) h[m[1]] = m[2];
  if (h.SetUp === '1' || h.FEN || (h.Variant && !/standard/i.test(h.Variant))) return null;
  const yo = usuario.trim().toLowerCase();
  const color = h.White?.toLowerCase() === yo ? 0 : h.Black?.toLowerCase() === yo ? 1 : -1;
  if (color < 0) return null;
  const puntos = { '1-0': [1, 0], '0-1': [0, 1], '1/2-1/2': [0.5, 0.5] }[h.Result];
  if (!puntos) return null;

  const cuerpo = pgn.replace(/^\[.*\]\s*$/gm, '');
  const ch = new Chess(), plys = [];
  let prof = 0;
  for (const m of cuerpo.matchAll(/\{([^}]*)\}|;[^\n]*|([()])|([^\s(){};]+)/g)) {
    if (m[2]) { prof += m[2] === '(' ? 1 : -1; continue; }
    if (prof > 0) continue;
    if (m[1] !== undefined) {
      const c = /\[%clk (\d+):(\d+):([\d.]+)\]/.exec(m[1]);
      if (c && plys.length) plys.at(-1).reloj = +c[1] * 3600 + +c[2] * 60 + +c[3];
      continue;
    }
    if (!m[3]) continue;
    const san = m[3].replace(/^\d+\.*/, '');
    if (!san || san[0] === '$' || /^(1-0|0-1|1\/2-1\/2|\*|-0|-1|\/2-1\/2)$/.test(san) || /^[!?]+$/.test(san)) continue;
    let j;
    try { j = ch.move(san); } catch { return null; }
    plys.push({ san: j.san, uci: j.from + j.to + (j.promotion || ''), fen: j.before, pieza: j.piece, captura: j.captured || '', reloj: null });
  }
  if (plys.length < 10) return null;

  const tc = h.TimeControl || '-', [base, inc] = tc.includes('/') ? [0, 0] : tc.split('+').map(Number);
  const inicio = h.UTCDate && h.UTCTime ? Date.parse(`${h.UTCDate.replace(/\./g, '-')}T${h.UTCTime}Z`) / 1000
    : Date.parse((h.UTCDate || h.Date || '').replace(/\./g, '-')) / 1000;
  const fin = meta.fin ?? (inicio || 0);
  const ritmo = meta.ritmo ?? ritmoDe(tc);
  const ap = nombreApertura(h);
  let motivoFin = meta.motivoFin;
  if (!motivoFin) {
    const t = (h.Termination || '').toLowerCase();
    const como = ch.isCheckmate() ? 'checkmated' : /time/.test(t) ? 'timeout' : /abandon/.test(t) ? 'abandoned' : 'resigned';
    motivoFin = puntos.map(x => (x === 1 ? 'win' : x === 0 ? como : 'agreed'));
  }
  return {
    id: meta.id ?? `pgn:${h.White}:${h.Black}:${h.UTCDate || h.Date}:${h.UTCTime || ''}:${plys.map(p => p.uci).join('')}`,
    url: meta.url ?? (/^https:\/\//.test(h.Link || h.Site || '') ? h.Link || h.Site : null),
    ritmo, base: ritmo === 'daily' ? 0 : base || 0, inc: inc || 0, inicio: inicio || fin, hayHora: !!(h.UTCTime), ultimo: fin,
    color, puntos, motivoFin,
    jugadores: [h.White, h.Black],
    elo: meta.elo ?? [+h.WhiteElo || null, +h.BlackElo || null],
    apertura: ap.completo, familia: ap.familia,
    plys, fenFinal: ch.fen(),
    fin: ch.isCheckmate() ? 'mate' : ch.isStalemate() || ch.isInsufficientMaterial() ? 'tablas' : null,
  };
}

const ES = {
  'Sicilian Defense': 'Defensa Siciliana', 'French Defense': 'Defensa Francesa', 'Caro Kann Defense': 'Defensa Caro-Kann',
  'Italian Game': 'Apertura Italiana', 'Ruy Lopez Opening': 'Apertura Española', 'Ruy Lopez': 'Apertura Española', 'Scotch Game': 'Apertura Escocesa',
  'Scandinavian Defense': 'Defensa Escandinava', 'Queens Pawn Opening': 'Peón de dama', 'Queens Pawn Game': 'Peón de dama', 'Queens Gambit': 'Gambito de dama',
  'Queens Gambit Declined': 'Gambito de dama rehusado', 'Queens Gambit Accepted': 'Gambito de dama aceptado', 'Kings Pawn Opening': 'Peón de rey', 'Kings Pawn Game': 'Peón de rey',
  'English Opening': 'Apertura Inglesa', 'Slav Defense': 'Defensa Eslava', 'Semi Slav Defense': 'Defensa Semieslava', 'Kings Indian Defense': 'India de rey',
  'Kings Indian Attack': 'Ataque indio de rey', 'Nimzo Indian Defense': 'Defensa Nimzoindia', 'Queens Indian Defense': 'India de dama', 'Indian Game': 'Defensa India',
  'Grunfeld Defense': 'Defensa Grünfeld', 'Dutch Defense': 'Defensa Holandesa', 'Pirc Defense': 'Defensa Pirc', 'Modern Defense': 'Defensa Moderna',
  'Alekhines Defense': 'Defensa Alekhine', 'Alekhine Defense': 'Defensa Alekhine', 'Vienna Game': 'Apertura Vienesa', 'Four Knights Game': 'Cuatro caballos', 'Three Knights Opening': 'Tres caballos',
  'Petrovs Defense': 'Defensa Petrov', 'Russian Game': 'Defensa Petrov', 'Philidor Defense': 'Defensa Philidor', 'Kings Gambit': 'Gambito de rey',
  'Kings Gambit Accepted': 'Gambito de rey aceptado', 'Kings Gambit Declined': 'Gambito de rey rehusado', 'Bishops Opening': 'Apertura de alfil', 'Reti Opening': 'Apertura Réti', 'Zukertort Opening': 'Apertura Zukertort',
  'London System': 'Sistema Londres', 'Queens Pawn Opening Accelerated London System': 'Sistema Londres', 'Queens Pawn Opening London System': 'Sistema Londres', 'Catalan Opening': 'Apertura Catalana', 'Benoni Defense': 'Defensa Benoni', 'Birds Opening': 'Apertura Bird',
  'Bird Opening': 'Apertura Bird', 'Trompowsky Attack': 'Ataque Trompowsky', 'Nimzowitsch Larsen Attack': 'Ataque Nimzo-Larsen', 'Nimzowitsch Defense': 'Defensa Nimzowitsch', 'Van t Kruijs Opening': 'Apertura Van’t Kruijs',
  'Torre Attack': 'Ataque Torre', 'Mieses Opening': 'Apertura Mieses', 'Old Indian Defense': 'India antigua', 'Saragossa Opening': 'Apertura Zaragoza', 'Hungarian Opening': 'Apertura Húngara', 'Colle System': 'Sistema Colle', 'Richter Veresov Attack': 'Ataque Veresov', 'Blackmar Diemer Gambit': 'Gambito Blackmar-Diemer', 'Elephant Gambit': 'Gambito Elefante', 'Latvian Gambit': 'Gambito Letón', 'Wayward Queen Attack': 'Ataque de dama prematuro', 'Kings Fianchetto Opening': 'Fianchetto de rey',
  'Center Game': 'Apertura del centro', 'Danish Gambit': 'Gambito danés', 'Ponziani Opening': 'Apertura Ponziani', 'Giuoco Piano Game': 'Apertura Italiana', 'Englund Gambit': 'Gambito Englund', 'Benko Gambit': 'Gambito Benko', 'Polish Opening': 'Apertura Polaca', 'Grob Opening': 'Apertura Grob', 'Owens Defense': 'Defensa Owen', 'Budapest Gambit': 'Gambito Budapest',
};

function nombreApertura(h) {
  let n = h.ECOUrl ? decodeURIComponent(h.ECOUrl.split('/').pop()).replace(/(-|\.\.\.)\d+\..*$/, '').replace(/\.\.\..*$/, '').replace(/-/g, ' ') : h.Opening || '';
  n = n.replace(/[':,]/g, '').replace(/\s+/g, ' ').trim();
  if (!n || /^Undefined/i.test(n) || n === '?') return { completo: h.ECO || 'Sin clasificar', familia: 'Sin clasificar' };
  const m = /London System/.test(n) ? ['London System'] : /^.*?\b(Defense|Opening|Game|Gambit|Attack|System|Ruy Lopez)\b( Accepted| Declined)?/.exec(n);
  let f = (m ? m[0] : n.split(' ').slice(0, 2).join(' ')).trim();
  if (/^Ruy Lopez/.test(n)) f = 'Ruy Lopez';
  if (/Sicilian Defense/.test(n)) f = 'Sicilian Defense';
  return { completo: n, familia: ES[f] || f };
}
