// Utilidades ligeras de tablero: sin legalidad completa, pero muy rápidas.
// Un tablero es un array de 64: índice 0 = a8, 63 = h1. Mayúsculas = blancas, '' = vacío.

export const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NOMBRE_PIEZA = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };

export const casilla = s => (8 - +s[1]) * 8 + (s.charCodeAt(0) - 97);
export const nombreCasilla = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));
export const esBlanca = p => p !== '' && p < 'a';
export const valor = p => (p ? VALOR[p.toLowerCase()] : 0);

export function leerFEN(fen) {
  const b = [];
  for (const c of fen.split(' ')[0]) {
    if (c === '/') continue;
    if (c >= '1' && c <= '8') for (let k = 0; k < +c; k++) b.push('');
    else b.push(c);
  }
  return b;
}

const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const RECT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SALTO = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const REY = [...DIAG, ...RECT];
const DESLIZA = { b: DIAG, r: RECT, q: REY };

/** Casillas atacadas por la pieza situada en s. */
export function ataques(b, s) {
  const p = b[s];
  if (!p) return [];
  const t = p.toLowerCase(), f = s >> 3, c = s % 8, res = [];
  const mete = (ff, cc) => {
    if (ff < 0 || ff > 7 || cc < 0 || cc > 7) return false;
    res.push(ff * 8 + cc);
    return b[ff * 8 + cc] === '';
  };
  if (t === 'p') { const d = esBlanca(p) ? -1 : 1; mete(f + d, c - 1); mete(f + d, c + 1); }
  else if (t === 'n') for (const [x, y] of SALTO) mete(f + x, c + y);
  else if (t === 'k') for (const [x, y] of REY) mete(f + x, c + y);
  else for (const [x, y] of DESLIZA[t]) { let k = 1; while (mete(f + x * k, c + y * k)) k++; }
  return res;
}

/** Casillas con piezas del bando indicado que atacan s. */
export function atacantes(b, s, blanco) {
  const res = [];
  for (let i = 0; i < 64; i++)
    if (b[i] && esBlanca(b[i]) === blanco && i !== s && ataques(b, i).includes(s)) res.push(i);
  return res;
}

/** Lo máximo que gana `blanco` iniciando cambios en la casilla s. */
export function cambio(b, s, blanco) {
  if (!b[s]) return 0;
  const at = atacantes(b, s, blanco);
  if (!at.length) return 0;
  at.sort((x, y) => valor(b[x]) - valor(b[y]));
  const a = at[0];
  const b2 = b.slice();
  b2[s] = b[a]; b2[a] = '';
  if (valor(b[a]) === 100 && atacantes(b2, s, !blanco).length) return 0;
  return Math.max(0, valor(b[s]) - cambio(b2, s, !blanco));
}

/** Aplica una jugada UCI y devuelve un tablero nuevo. */
export function aplicar(b, uci) {
  const n = b.slice(), o = casilla(uci), d = casilla(uci.slice(2, 4)), p = b[o];
  const t = p.toLowerCase();
  if (t === 'p' && o % 8 !== d % 8 && !b[d]) n[(o >> 3) * 8 + (d % 8)] = '';
  n[d] = uci[4] ? (esBlanca(p) ? uci[4].toUpperCase() : uci[4]) : p;
  n[o] = '';
  if (t === 'k' && Math.abs(o - d) === 2) {
    if (d > o) { n[d - 1] = n[d + 1]; n[d + 1] = ''; }
    else { n[d + 1] = n[d - 2]; n[d - 2] = ''; }
  }
  return n;
}

/** Material de blancas menos negras. */
export function material(b) {
  let m = 0;
  for (const p of b) if (p && p !== 'K' && p !== 'k') m += esBlanca(p) ? valor(p) : -valor(p);
  return m;
}

/** Material que gana `blanco` a lo largo de una variante, medido en la última posición tranquila. */
export function gananciaVariante(b, pv, blanco) {
  const signo = blanco ? 1 : -1, m0 = material(b);
  let act = b, ultima = null;
  for (let k = 0; k < pv.length; k++) {
    act = aplicar(act, pv[k]);
    const sig = pv[k + 1];
    const sigCaptura = sig && act[casilla(sig.slice(2, 4))] !== '';
    if (!sigCaptura) {
      // Si la variante acaba en plena captura, se cierra el cambio a mano.
      const d = casilla(pv[k].slice(2, 4));
      const cierre = sig ? 0 : cambio(act, d, !esBlanca(act[d])) * (esBlanca(act[d]) === blanco ? -1 : 1);
      ultima = signo * (material(act) - m0) + cierre;
    }
  }
  return ultima ?? 0;
}

const rayo = (b, s, dir) => {
  const vistos = [];
  let f = (s >> 3) + dir[0], c = (s % 8) + dir[1];
  while (f >= 0 && f < 8 && c >= 0 && c < 8) {
    if (b[f * 8 + c]) vistos.push(f * 8 + c);
    f += dir[0]; c += dir[1];
  }
  return vistos;
};

/** Reconoce el motivo táctico principal de una variante ganadora. Es una heurística geométrica. */
export function motivo(b, pv, blanco) {
  let act = b;
  for (let k = 0; k < Math.min(pv.length, 5); k++) {
    const antes = act;
    act = aplicar(act, pv[k]);
    if (k % 2) continue;
    const d = casilla(pv[k].slice(2, 4)), o = casilla(pv[k]), p = act[d], v = valor(p), t = p.toLowerCase();
    const segura = cambio(act, d, !blanco) === 0;
    const enemiga = s => act[s] && esBlanca(act[s]) !== blanco;
    const suelta = s => atacantes(act, s, !blanco).length === 0;
    if (segura) {
      const blancos = ataques(act, d).filter(s => enemiga(s) &&
        (t === 'k' ? valor(act[s]) >= 3 && suelta(s)
          : valor(act[s]) > v || (valor(act[s]) >= 3 && suelta(s))));
      if (blancos.length >= 2) return { id: 'doble', pieza: t };
    }
    if (DESLIZA[t] && segura) {
      for (const dir of DESLIZA[t]) {
        const [x, y] = rayo(act, d, dir);
        if (x === undefined || y === undefined || !enemiga(x) || !enemiga(y)) continue;
        const vx = valor(act[x]), vy = valor(act[y]);
        if (vx >= 3 && vx < 100 && vy > vx) return { id: 'clavada', pieza: t };
        if (vx > vy && vx >= 9 && vy >= 3 && suelta(y)) return { id: 'enfilada', pieza: t };
      }
    }
    for (let i = 0; i < 64; i++) {
      if (i === d || !act[i] || esBlanca(act[i]) !== blanco || !DESLIZA[act[i].toLowerCase()]) continue;
      if (antes[i] !== act[i]) continue;
      const previos = ataques(antes, i);
      if (!previos.includes(o)) continue;
      const nuevo = ataques(act, i).some(s => enemiga(s) && !previos.includes(s) &&
        (valor(act[s]) > valor(act[i]) || (valor(act[s]) >= 3 && suelta(s))));
      if (nuevo) return { id: 'descubierta', pieza: act[i].toLowerCase() };
    }
  }
  return { id: 'combinacion', pieza: pv.length ? b[casilla(pv[0])].toLowerCase() : 'p' };
}
