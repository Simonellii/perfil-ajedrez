// Gráficos en HTML/SVG sin dependencias. «Tú» siempre azul, «rivales» siempre naranja.
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (x, d = 1) => (x === null || x === undefined || Number.isNaN(x) ? '–' : x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const signo = (x, d = 0) => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), d);

export const LEYENDA = '<div class="leyenda"><span><i class="c-yo"></i>Tú</span><span><i class="c-rival"></i>Tus rivales</span></div>';

export const tabla = (cab, filas) => `<div class="tabla"><table><thead><tr>${cab.map((c, i) => `<th${i ? ' class="num"' : ''}>${c}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map((c, i) => `<td${i ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export function figura({ titulo, sub = '', leyenda = false, cuerpo, datos = '', nota = '' }) {
  return `<figure><figcaption><h3>${titulo}</h3>${sub ? `<p>${sub}</p>` : ''}</figcaption>${leyenda ? LEYENDA : ''}${cuerpo}${nota ? `<p class="nota">${nota}</p>` : ''}${datos ? `<details class="datos"><summary>Ver los datos</summary>${datos}</details>` : ''}</figure>`;
}

/** Barras dobles horizontales. filas: [{nombre, yo, rival, pista}] */
export function barrasPar(filas, { dec = 1, u = '', max } = {}) {
  const M = max ?? Math.max(...filas.flatMap(f => [f.yo ?? 0, f.rival ?? 0]), 1e-9);
  return `<div class="pares">${filas.map(f => `<div class="par" data-pista="${esc(f.pista ?? `${f.nombre}\nTú: ${num(f.yo, dec)}${u}\nRivales: ${num(f.rival, dec)}${u}`)}" tabindex="0">
    <span class="rot">${esc(f.nombre)}</span><span class="barras">
      ${['yo', 'rival'].map(q => `<span class="carril"><b class="c-${q}" style="width:calc((100% - 64px) * ${Math.max(0, (f[q] ?? 0) / M)})"></b><em>${num(f[q], dec)}${f[q] == null ? '' : u}</em></span>`).join('')}
    </span></div>`).join('')}</div>`;
}

/** Barras simples. filas: [{nombre, v, pista}] */
export function barras(filas, { dec = 0, u = '', max } = {}) {
  const M = max ?? Math.max(...filas.map(f => f.v ?? 0), 1e-9);
  return `<div class="pares simple">${filas.map(f => `<div class="par" data-pista="${esc(f.pista ?? `${f.nombre}: ${num(f.v, dec)}${u}`)}" tabindex="0"><span class="rot">${esc(f.nombre)}</span><span class="barras"><span class="carril"><b class="c-yo" style="width:calc((100% - 64px) * ${(f.v ?? 0) / M})"></b><em>${num(f.v, dec)}${f.v == null ? '' : u}</em></span></span></div>`).join('')}</div>`;
}

/** Comparación con los rivales: a la derecha, mejor; a la izquierda, peor. */
export function divergente(ms, explica) {
  const T = 60;
  return `<div class="div-cab"><span></span><span class="ejes"><i>← peor que tus rivales</i><i>mejor →</i></span><span></span></div><div class="diver">${ms.map(m => {
    const w = (Math.min(T, Math.abs(m.rel)) / T) * 50, cl = m.certeza === 'nula' ? 'neutro' : m.rel >= 0 ? 'mejor' : 'peor';
    return `<div class="dfila" tabindex="0" data-pista="${esc(`${m.n}\n${explica(m)}\nDiferencia ${{ clara: 'clara', probable: 'probable', nula: 'no concluyente' }[m.certeza]}`)}"><span class="rot">${esc(m.n)}</span><span class="dcarril"><b class="${cl}" style="width:${w}%;${m.rel >= 0 ? 'left:50%' : `right:50%`}"></b></span><span class="dval">${signo(m.rel)} %<small>${{ clara: 'clara', probable: 'probable', nula: 'sin certeza' }[m.certeza]}</small></span></div>`;
  }).join('')}</div>`;
}

const bonito = (a, b, n = 4) => {
  const r = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(r)), k = [1, 2, 2.5, 5, 10].find(x => x * p >= r) * p, v = [];
  for (let x = Math.ceil(a / k - 1e-9) * k; x <= b + 1e-9; x += k) v.push(+x.toFixed(6));
  return v;
};

/** Gráfico de líneas. Se pinta al ancho real del contenedor y se repinta al cambiar de tamaño. */
export function lineas(el, { series, y: [y0, y1], fx = x => x, fy = v => num(v, 0), ejeX = '', ref, pista, alto = 240 }) {
  const pinta = () => {
    const W = el.clientWidth;
    if (!W) return;
    const m = { i: 44, d: 16, a: 12, b: 40 }, H = alto;
    const xs = series[0].p.map(p => p.x), x0 = xs[0], x1 = Math.max(xs.at(-1), x0 + 1);
    const X = x => m.i + ((x - x0) / (x1 - x0)) * (W - m.i - m.d), Y = v => m.a + (1 - (v - y0) / (y1 - y0)) * (H - m.a - m.b);
    const tx = bonito(x0, x1, Math.max(3, Math.floor(W / 110))).filter(x => Number.isInteger(x));
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(ejeX)}">
      ${bonito(y0, y1).map(v => `<line class="rejilla" x1="${m.i}" x2="${W - m.d}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.i - 8}" y="${Y(v) + 4}" text-anchor="end">${fy(v)}</text>`).join('')}
      <line class="base" x1="${m.i}" x2="${W - m.d}" y1="${H - m.b}" y2="${H - m.b}"/>
      ${tx.map(x => `<text x="${X(x)}" y="${H - m.b + 17}" text-anchor="middle">${fx(x)}</text>`).join('')}
      <text x="${(m.i + W - m.d) / 2}" y="${H - 5}" text-anchor="middle">${esc(ejeX)}</text>
      ${ref ? `<line class="refe" x1="${m.i}" x2="${W - m.d}" y1="${Y(ref.v)}" y2="${Y(ref.v)}"/><text x="${W - m.d}" y="${Y(ref.v) - 6}" text-anchor="end">${esc(ref.n)}</text>` : ''}
      ${series.map(s => `<polyline class="linea l-${s.c}" points="${s.p.map(p => `${X(p.x)},${Y(p.y)}`).join(' ')}"/><circle class="punto p-${s.c}" r="4.5" cx="${X(s.p.at(-1).x)}" cy="${Y(s.p.at(-1).y)}"/>`).join('')}
      <g class="cursor" hidden><line y1="${m.a}" y2="${H - m.b}"/>${series.map(s => `<circle class="punto p-${s.c}" r="4.5"/>`).join('')}</g>
      <rect x="${m.i}" y="0" width="${Math.max(0, W - m.i - m.d)}" height="${H - m.b}" fill="transparent"/></svg>`;
    const svg = el.firstChild, g = svg.querySelector('.cursor'), caja = svg.querySelector('rect');
    caja.onpointermove = e => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      let k = 0;
      xs.forEach((x, i) => { if (Math.abs(X(x) - px) < Math.abs(X(xs[k]) - px)) k = i; });
      g.removeAttribute('hidden');
      g.querySelector('line').setAttribute('x1', X(xs[k])); g.querySelector('line').setAttribute('x2', X(xs[k]));
      g.querySelectorAll('circle').forEach((c, i) => { c.setAttribute('cx', X(xs[k])); c.setAttribute('cy', Y(series[i].p[k].y)); });
      muestraPista(pista(k), e.clientX, e.clientY);
    };
    caja.onpointerleave = () => { g.setAttribute('hidden', ''); ocultaPista(); };
  };
  let ancho = 0;
  new ResizeObserver(() => { if (el.clientWidth !== ancho) { ancho = el.clientWidth; pinta(); } }).observe(el);
}

/**
 * Radar: los rivales son el polígono regular de referencia y tú te sales (mejor) o te metes (peor).
 * ejes: [{nombre: 'dos|líneas', rel, duda, pista}], con rel en % respecto a los rivales.
 */
export function radar(el, ejes) {
  const T = 60, n = ejes.length, radio = rel => 0.55 + (0.45 * Math.max(-T, Math.min(T, rel))) / T;
  const pinta = () => {
    const W = el.clientWidth;
    if (!W) return;
    const R = Math.max(50, Math.min(170, W / 2 - 72)), H = 2 * R + 122, cx = W / 2, cy = R + 50;
    const en = (k, r) => { const a = (2 * Math.PI * k) / n - Math.PI / 2; return [cx + R * r * Math.cos(a), cy + R * r * Math.sin(a)]; };
    const poli = f => ejes.map((e, k) => en(k, f(e)).map(v => v.toFixed(1)).join(',')).join(' ');
    el.innerHTML = `<svg class="radar" width="${W}" height="${H}" role="img" aria-label="${esc('Tú frente a tus rivales. ' + ejes.map(e => `${e.nombre.replace('|', ' ')}: ${signo(e.rel)} %`).join('; '))}">
      ${[-30, 30, 60].map(v => `<polygon class="malla" points="${poli(() => radio(v))}"/>`).join('')}
      ${ejes.map((_, k) => { const [x, y] = en(k, 1); return `<line class="rejilla" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`; }).join('')}
      <polygon class="area a-rival" points="${poli(() => radio(0))}"/>
      <polygon class="area a-yo" points="${poli(e => radio(e.rel))}"/>
      ${ejes.map((e, k) => {
        const [x, y] = en(k, radio(e.rel)), [lx, ly] = en(k, 1 + 14 / R), c = Math.cos((2 * Math.PI * k) / n - Math.PI / 2), s = Math.sin((2 * Math.PI * k) / n - Math.PI / 2);
        const lin = e.nombre.split('|'), alto = 15 * lin.length, y0 = ly + 4 + (s < -0.9 ? -alto : s > 0.9 ? 8 : -alto / 2);
        const ancla = Math.abs(c) < 0.1 ? 'middle' : c > 0 ? 'start' : 'end';
        return `<g data-pista="${esc(e.pista)}"><circle class="punto p-yo${e.duda ? ' duda' : ''}" cx="${x}" cy="${y}" r="5"/><circle cx="${x}" cy="${y}" r="16" fill="transparent"/>
          <text text-anchor="${ancla}">${lin.map((l, i) => `<tspan x="${lx}" y="${y0 + 15 * i}">${esc(l)}</tspan>`).join('')}<tspan class="val" x="${lx}" y="${y0 + alto}">${signo(e.rel)} %</tspan></text></g>`;
      }).join('')}</svg>`;
  };
  let ancho = 0;
  new ResizeObserver(() => { if (el.clientWidth !== ancho) { ancho = el.clientWidth; pinta(); } }).observe(el);
}

// ---------- Globo de información compartido ----------
let globo;
export function muestraPista(texto, x, y) {
  globo ??= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'globo' }));
  const [t, ...r] = texto.split('\n');
  globo.replaceChildren(Object.assign(document.createElement('strong'), { textContent: t }), ...r.map(l => Object.assign(document.createElement('div'), { textContent: l })));
  globo.style.display = 'block';
  const w = globo.offsetWidth, h = globo.offsetHeight;
  globo.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px';
  globo.style.top = (y + h + 20 > innerHeight ? y - h - 12 : y + 16) + 'px';
}
export const ocultaPista = () => { if (globo) globo.style.display = 'none'; };

document.addEventListener('pointermove', e => {
  const t = e.target.closest?.('[data-pista]');
  if (t) muestraPista(t.dataset.pista, e.clientX, e.clientY);
  else if (!e.target.closest?.('svg:not(.radar)')) ocultaPista();
});
document.addEventListener('focusin', e => {
  const t = e.target.closest?.('[data-pista]');
  if (t && t.matches(':focus-visible')) { const r = t.getBoundingClientRect(); muestraPista(t.dataset.pista, r.left + r.width / 3, r.bottom - 10); }
});
document.addEventListener('focusout', ocultaPista);
