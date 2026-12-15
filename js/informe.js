// Monta el informe a partir del perfil calculado.
import { esc, num, signo, figura, tabla, barrasPar, barras, divergente, lineas, radar } from './graficos.js';
import { explica, resumenTexto } from './perfil.js';
import { REFERENCIA } from './referencia.js';
import { NOMBRE_PIEZA, nombreCasilla } from './tablero.js';
import { pinta, ejercicios, abrePartida, esp, variante, nombreMotivo } from './visor.js';

const RITMO = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rápidas', daily: 'Por correspondencia' };
const pc = (x, d = 0) => (x === null || x === undefined ? '–' : num(x, d) + ' %');
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
// Nombres del radar; la barra parte la línea
const CORTO = { apertura: 'Apertura', medio: 'Medio|juego', final: 'Finales', regalo: 'No regalar|piezas', tactica: 'Ver táctica|del rival', ocasion: 'Táctica|propia', castigo: 'Castigar|errores', posicional: 'Juego|posicional', cerradas: 'Posiciones|cerradas', abiertas: 'Posiciones|abiertas', sindamas: 'Juego sin|damas', opuestos: 'Enroques|opuestos', igualada: 'Posiciones|igualadas', conversion: 'Rematar|ganadas', defensa: 'Salvar|perdidas', trasError: 'Calma tras|un error', apuro: 'Apuros|de tiempo', sinprisa: 'Con tiempo|de sobra' };
const POCAS = 8; // por debajo de esto no se sacan conclusiones

export function pintaInforme(raiz, R, sinAnalizar) {
  const S = [];
  const sec = (id, titulo, intro, html) => S.push({ id, titulo, html: `<section id="${id}"><h2>${titulo}</h2>${intro ? `<p class="intro">${intro}</p>` : ''}${html}</section>` });

  // ---------- Resumen
  const tile = (n, v, d) => `<div class="tile"><span>${n}</span><strong>${v}</strong><small>${d}</small></div>`;
  const duelo = (v, titulo, vacio) => `<div><h3>${titulo}</h3>${v.length ? `<ul class="puntos">${v.slice(0, 3).map(m => `<li><strong>${m.n}</strong><span>${mayus(explica(m))}.${m.certeza === 'probable' ? ' <em>Indicio, no seguro.</em>' : ''}</span></li>`).join('')}</ul>` : `<p class="nota">${vacio}</p>`}</div>`;
  const cara = R.radar.length < 3 ? '' : figura({ titulo: 'Tú contra tus rivales', sub: 'Si tu línea se mete por dentro de la suya, ahí destacan ellos; si se sale, destacas tú. Punto hueco: la diferencia puede ser casualidad.', leyenda: true,
    cuerpo: `<div class="cara"><div id="g-radar"></div><div class="duelo">${duelo(R.debiles, 'Donde destacan ellos', 'En nada con suficiente certeza.')}${duelo(R.fuertes, 'Donde destacas tú', 'En nada con suficiente certeza.')}</div></div>` });
  const cab = `<section id="resumen" class="portada"><p class="quien">${esc(R.usuario)} · ${R.N} partidas${R.eloRival ? ` · rivales de ${num(R.eloRival, 0)} de media` : ''}</p>
    <h1>${esc(R.retrato.titulo)}</h1><div class="retrato">${R.retrato.texto.map(t => `<p>${esc(t)}</p>`).join('')}</div>
    <div class="tiles">
      ${tile('Precisión', pc(R.precision.yo, 1), `rivales ${pc(R.precision.rival, 1)}`)}
      ${tile('Puntos conseguidos', pc(R.total.pct), `${R.total.v} ganadas, ${R.total.t} tablas, ${R.total.d} perdidas`)}
      ${tile('Errores graves por partida', num(R.graves.yo, 1), `rivales ${num(R.graves.rival, 1)}`)}
      ${tile('Partidas ganadas que rematas', R.ganadas.n ? pc(100 * R.ganadas.v / R.ganadas.n) : '–', `${R.ganadas.v} de ${R.ganadas.n} con ventaja decisiva`)}
    </div>
    ${cara}
    ${R.N < 40 ? `<p class="aviso">Con ${R.N} partidas muchas diferencias pueden ser casualidad. A partir de 100 el estudio es bastante más fiable.</p>` : ''}
    ${sinAnalizar ? `<p class="aviso">${sinAnalizar} partidas se han quedado sin analizar y no cuentan en este informe.</p>` : ''}
    <div class="botones"><button class="imprime">Guardar como PDF</button><button class="copia">Copiar resumen en texto</button></div></section>`;

  // ---------- Fortalezas y debilidades
  const lista = (v, campo, vacio) => v.length ? `<ul class="puntos">${v.slice(0, 6).map(m => `<li><strong>${m[campo]}</strong><span>${mayus(explica(m))}.${m.certeza === 'probable' ? ' <em>Indicio, no seguro.</em>' : ''}</span></li>`).join('')}</ul>` : `<p class="nota">${vacio}</p>`;
  sec('balance', 'En qué eres mejor y en qué peor', 'Tus rivales tienen un nivel parecido al tuyo, así que sirven de vara de medir: se les ha analizado igual que a ti, en las mismas partidas.',
    `<div class="dos"><div><h3>Puntos fuertes</h3>${lista(R.fuertes, 'bien', 'Nada en lo que superes a tus rivales con suficiente certeza.')}</div><div><h3>Puntos débiles</h3>${lista(R.debiles, 'mal', 'Nada en lo que vayas por detrás con suficiente certeza.')}</div></div>` +
    figura({ titulo: 'Tú frente a tus rivales, faceta a faceta', sub: 'Porcentaje mejor o peor. En gris, las diferencias que podrían ser casualidad.', cuerpo: divergente([...R.metricas].sort((a, b) => b.rel - a.rel), explica),
      datos: tabla(['Faceta', 'Tú', 'Rivales', 'Diferencia', 'Certeza'], R.metricas.map(m => [m.n, num(m.yo, 2), num(m.rival, 2), signo(m.rel) + ' %', m.certeza === 'nula' ? 'no concluyente' : m.certeza])) }));

  // ---------- Plan
  sec('plan', 'Qué trabajar, por orden', 'Primero lo que te separa de tus rivales; después, lo que más puntos te cuesta.',
    `<ol class="plan">${R.plan.map((p, k) => `<li><h3>${p.titulo}</h3><p>${esc(p.porque)}</p><p>${p.que}</p>${p.tipos || p.fase ? `<button data-plan="${k}">Practicar con mis partidas</button>` : ''}</li>`).join('')}</ol>`);

  // ---------- Errores
  const suf = (v, f) => v.map(x => ({ nombre: f(x.id), yo: x.yo, rival: x.rival }));
  const maxMapa = Math.max(...R.mapa, 1), totalMapa = R.mapa.reduce((a, b) => a + b, 0);
  sec('errores', 'Por qué pierdes puntos', `En cada partida se te escapan de media ${num(R.fugaTotal.yo, 0)} puntos de probabilidad de victoria (a tus rivales, ${num(R.fugaTotal.rival, 0)}). De ellos, ${num(R.fugaMenor.yo, 0)} son imprecisiones pequeñas; el resto son errores que se reparten así.`,
    figura({ titulo: 'Coste de cada tipo de error', sub: 'Puntos de probabilidad de victoria perdidos por partida', leyenda: true,
      cuerpo: barrasPar(R.fugas.map(f => ({ nombre: f.nombre, yo: f.yo.coste, rival: f.rival.coste, pista: `${f.nombre}\nTú: ${num(f.yo.coste)} puntos, ${num(f.yo.n, 2)} veces por partida\nRivales: ${num(f.rival.coste)} puntos, ${num(f.rival.n, 2)} veces por partida` }))),
      datos: tabla(['Tipo', 'Tú: coste', 'Rivales: coste', 'Tú: veces', 'Rivales: veces'], R.fugas.map(f => [f.nombre, num(f.yo.coste), num(f.rival.coste), num(f.yo.n, 2), num(f.rival.n, 2)])) }) +
    `<div class="dos">${[
      R.regalos.length && figura({ titulo: 'Cómo regalas piezas', sub: 'Número de veces', leyenda: true, cuerpo: barrasPar(suf(R.regalos, x => mayus(nombreMotivo(x))), { dec: 0 }) }),
      R.motivosSufridos.length && figura({ titulo: 'Tácticas que no ves venir', sub: 'Número de veces', leyenda: true, cuerpo: barrasPar(suf(R.motivosSufridos, x => mayus(nombreMotivo(x))), { dec: 0 }) }),
      R.motivosPerdidos.length && figura({ titulo: 'Tácticas que dejas pasar', sub: 'Número de veces', leyenda: true, cuerpo: barrasPar(suf(R.motivosPerdidos, x => mayus(nombreMotivo(x))), { dec: 0 }) }),
      R.verdugos.length && figura({ titulo: 'Pieza rival que te castiga', sub: 'Pieza que ejecuta la táctica que no viste', leyenda: true, cuerpo: barrasPar(suf(R.verdugos, x => mayus(NOMBRE_PIEZA[x])), { dec: 0 }) }),
      figura({ titulo: 'Qué tal mueves cada pieza', sub: 'Puntos perdidos por jugada, desde la jugada 7', leyenda: true, cuerpo: barrasPar(R.piezas.map(p => ({ nombre: mayus(p.nombre), yo: p.yo.loss, rival: p.rival.loss })), { dec: 2 }) }),
      totalMapa >= 5 && figura({ titulo: 'Dónde se te caen las piezas', sub: `${totalMapa} piezas regaladas, vistas desde tu lado del tablero`, cuerpo: `<div class="mapa">${R.mapa.map((v, i) => `<span data-pista="${v} ${v === 1 ? 'pieza regalada' : 'piezas regaladas'}\nCasilla ${nombreCasilla(i)} con blancas, ${nombreCasilla(63 - i)} con negras" style="--v:${v / maxMapa}">${v || ''}</span>`).join('')}</div>` }),
    ].filter(Boolean).join('')}</div>`);

  // ---------- Derrotas
  const fin = v => v.map(x => ({ nombre: mayus(x.id), v: x.n }));
  sec('derrotas', 'Cómo ganas y cómo pierdes', `Tuviste ventaja decisiva en ${R.ganadas.n} partidas y ganaste ${R.ganadas.v}. Estuviste casi perdido en ${R.perdidas.n} y salvaste algo en ${R.perdidas.s}.${R.rendidasPronto ? ` Abandonaste ${R.rendidasPronto} ${R.rendidasPronto === 1 ? 'partida' : 'partidas'} con al menos un 25 % de opciones según el motor.` : ''}`.replace('Estuviste casi perdido', 'Llegaste a estar casi sin opciones'),
    (R.total.d ? figura({ titulo: `Causa principal de tus ${R.total.d} derrotas`, sub: 'Número de partidas', cuerpo: barras(R.causas.map(c => ({ nombre: c.nombre, v: c.n }))) }) : '') +
    `<div class="dos">${R.finVictorias.length ? figura({ titulo: 'Tus victorias terminan por', cuerpo: barras(fin(R.finVictorias)) }) : ''}${R.finDerrotas.length ? figura({ titulo: 'Tus derrotas terminan por', cuerpo: barras(fin(R.finDerrotas)) }) : ''}</div>`);

  // ---------- Fases
  const met = id => R.metricas.find(m => m.id === id), filaM = id => { const m = met(id); return m && { nombre: m.n, yo: m.yo, rival: m.rival, pista: `${m.n}\n${explica(m)}` }; };
  const tipos = ['cerradas', 'abiertas', 'sindamas', 'opuestos', 'igualada'].map(filaM).filter(Boolean), fases = ['apertura', 'medio', 'final'].map(filaM).filter(Boolean);
  sec('fases', 'Fases y tipos de posición', '',
    (R.curva.length > 3 ? figura({ titulo: 'Tu partida media', sub: 'Probabilidad media de victoria según avanza la partida. Por encima del 50 % vas mejor que el rival.', cuerpo: '<div class="lin" id="g-curva"></div>', datos: tabla(['Jugada', 'Tu probabilidad', 'Partidas'], R.curva.map(c => [c.x, pc(c.y, 1), c.n])) }) : '') +
    `<div class="dos">${fases.length ? figura({ titulo: 'Por fase', sub: 'Puntos perdidos por jugada (menos es mejor)', leyenda: true, cuerpo: barrasPar(fases, { dec: 2 }) }) : ''}${tipos.length ? figura({ titulo: 'Por tipo de posición', sub: 'Puntos perdidos por jugada (menos es mejor)', leyenda: true, cuerpo: barrasPar(tipos, { dec: 2 }) }) : ''}</div>` +
    (R.finales.length ? figura({ titulo: 'Tus finales', sub: 'Según las piezas que quedaban al empezar el final. «Llegas con» es tu probabilidad de victoria en ese momento.', cuerpo: tabla(['Final', 'Partidas', 'Llegas con', 'Puntos conseguidos', 'Pérdida por jugada', 'Rivales'], R.finales.map(f => [mayus(f.tipo), f.n, pc(f.entrada), pc(f.pct), num(f.yo.loss, 2), num(f.rival.loss, 2)])) }) : ''));

  // ---------- Aperturas
  const tAp = v => tabla(['Apertura', 'Partidas', 'Puntos', 'Tras la jugada 12', 'Pérdida por jugada'], v.slice(0, 10).map(a => [`<span data-pista="${esc(a.familia + '\n' + a.variantes.map(x => `${x.n} (${x.c})`).join('\n'))}" tabindex="0">${esc(a.familia)}</span>`, a.n, a.n < 3 ? `<span class="tenue">${pc(a.pct)}</span>` : pc(a.pct), pc(a.salida), num(a.loss, 2)]));
  const col = R.colores;
  sec('aperturas', 'Aperturas', `Con blancas sumas el ${pc(col[0].pct)} de los puntos (precisión ${pc(col[0].acc, 1)}) y con negras el ${pc(col[1].pct)} (precisión ${pc(col[1].acc, 1)}). «Tras la jugada 12» indica tu probabilidad media de victoria al salir de la apertura: separa lo que aporta la apertura de lo que pasa después.`,
    R.aperturas.map((v, c) => (v.length ? figura({ titulo: `Con ${c ? 'negras' : 'blancas'}`, cuerpo: tAp(v), nota: v.some(a => a.n < POCAS) ? `Las aperturas con menos de ${POCAS} partidas son solo orientativas.` : '' }) : '')).join('') +
    (R.repetidos.length ? `<h3>Errores que repites</h3><p class="nota">Posiciones de apertura a las que has llegado varias veces y en las que has fallado al menos dos. Corregir esto es lo más rentable que puedes hacer. En rojo, lo que juegas; en verde, lo mejor.</p><div class="rep">${R.repetidos.map((_, k) => `<div class="carta"><div data-rep="${k}"></div><p></p></div>`).join('')}</div>` : '<p class="nota">No hay ningún error de apertura que se repita en estas partidas.</p>'));

  // ---------- Reloj
  const T = R.reloj;
  if (T) {
    const dob = (q, u) => T[q].yo.map((x, k) => ({ nombre: x.nombre, yo: x.n >= 20 ? x.loss : null, rival: T[q].rival[k].n >= 20 ? T[q].rival[k].loss : null, pista: `${x.nombre}\nTú: ${num(x.loss, 2)} puntos por jugada, ${pc(x.graves, 1)} de errores (${num(x.n, 0)} jugadas)\nRivales: ${num(T[q].rival[k].loss, 2)} puntos, ${pc(T[q].rival[k].graves, 1)} (${num(T[q].rival[k].n, 0)} jugadas)` }));
    const tt = q => tabla(['Tramo', 'Tú', 'Rivales', 'Tus jugadas'], T[q].yo.map((x, k) => [x.nombre, num(x.loss, 2), num(T[q].rival[k].loss, 2), num(x.n, 0)]));
    sec('reloj', 'Uso del reloj', `Gastas ${num(T.medio.yo)} s por jugada; tus rivales, ${num(T.medio.rival)} s. Bajas del 10 % del reloj en el ${pc(T.apuros.yo)} de las partidas (ellos, en el ${pc(T.apuros.rival)}). Has perdido ${T.porTiempo.yo} por tiempo y has ganado ${T.porTiempo.rival} así.${T.impulsivos ? ` De tus ${T.impulsivos.total} errores graves con la partida en juego, ${T.impulsivos.n} (${pc(T.impulsivos.pct)}) fueron jugadas de menos de 3 segundos con al menos el 30 % del reloj por gastar.` : ''}`,
      figura({ titulo: 'Reloj que te queda', sub: 'Porcentaje medio del tiempo inicial antes de cada jugada', leyenda: true, cuerpo: '<div class="lin" id="g-reloj"></div>', datos: tabla(['Jugada', 'Tú', 'Rivales', 'Partidas'], T.curva.map(c => [c.x, pc(c.yo), pc(c.rival), c.n])) }) +
      `<div class="dos">${figura({ titulo: 'Fallos según el tiempo que queda', sub: 'Puntos perdidos por jugada desde la jugada 9', leyenda: true, cuerpo: barrasPar(dob('restante'), { dec: 2 }), datos: tt('restante') })}${figura({ titulo: 'Fallos según lo que piensas', sub: 'Puntos perdidos por jugada desde la jugada 9', leyenda: true, cuerpo: barrasPar(dob('pensado'), { dec: 2 }), datos: tt('pensado'), nota: 'Pensar mucho no causa errores: se piensa más en las posiciones difíciles. Compárate con tus rivales, no entre filas.' })}</div>` +
      figura({ titulo: 'Segundos por jugada en cada fase', leyenda: true, cuerpo: barrasPar(T.fases.map(f => ({ nombre: { apertura: 'Apertura', medio: 'Medio juego', final: 'Final' }[f.f], yo: f.yo, rival: f.rival })), { u: ' s' }) }));
  }

  // ---------- Cabeza
  const tB = (cab, v, extra = []) => tabla([cab, 'Partidas', 'Puntos', ...extra.map(e => e[0]), 'Tu precisión', 'Rivales'], v.map(x => { const c = x.n < POCAS ? 'tenue' : ''; const t = s => `<span class="${c}">${s}</span>`; return [x.nombre, x.n, t(pc(x.pct)), ...extra.map(e => t(e[1](x))), t(pc(x.acc, 1)), t(pc(x.accR, 1))]; }));
  if (R.racha[0].n || R.rivales.length) sec('cabeza', 'Cabeza, sesiones y rivales', `Una sesión son partidas seguidas con menos de 45 minutos entre ellas. En tono apagado, los grupos de menos de ${POCAS} partidas: ahí no saques conclusiones.`,
    (R.racha[0].n ? figura({ titulo: '¿Te afecta el resultado anterior?', cuerpo: tB('Momento', R.racha) }) + figura({ titulo: '¿Te cansas?', cuerpo: tB('Dentro de la sesión', R.sesion) }) + figura({ titulo: '¿A qué hora juegas mejor?', sub: 'Según la hora de este ordenador', cuerpo: tB('Franja', R.horas) }) : '') +
    (R.rivales.length ? figura({ titulo: 'Según la fuerza del rival', sub: '«Esperado» es lo que predice la diferencia de Elo', cuerpo: tB('Rival', R.rivales, [['Esperado', x => pc(x.esperado)]]) }) : ''));

  // ---------- Estilo
  const G = R.agresividad;
  sec('estilo', 'Tu estilo', `Aquí no hay bueno ni malo, solo cómo eres. Tus partidas duran ${num(R.longitud, 0)} jugadas de media.`,
    (G ? figura({ titulo: '¿Cuánta agresividad hay en tu juego?', sub: `Comparada con una muestra de ${REFERENCIA.n} jugadores de chess.com, ajustando por Elo y ritmo. Son dos cosas distintas: se puede tener mucho de una y poco de la otra.`,
      cuerpo: `<div class="dos">${[['ataque', 'Ataque directo', 'Llevar las piezas hacia el rey rival'], ['filo', 'Juego afilado', 'Entrar en posiciones de doble filo']].map(([g, n, d]) => `<div class="eje"><h4>${n}: más que el ${G[g]} %</h4><p class="nota">${d}</p><div class="escala" role="img" aria-label="${n}: percentil ${G[g]}"><i style="left:${G[g]}%"></i></div><div class="ejes"><i>poco</i><i>normal</i><i>mucho</i></div>${
        tabla(['De dónde sale', 'Tú', 'Lo normal', 'Más que el'], G.filas.filter(f => f.g === g).map(f => [`${f.n} <small>(${f.u})</small>`, num(f.valor, f.id === 'presion' ? 2 : 1), num(f.esp, f.id === 'presion' ? 2 : 1), pc(f.pct)]))}</div>`).join('')}</div>`,
      nota: `Cuenta las jugadas 6 a 40 antes del final, acertadas o no: ser agresivo no es lo mismo que atacar bien.${G.n < 40 ? ` Con ${G.n} partidas el dato es orientativo.` : ''}${G.fuera ? ` Tu Elo medio queda fuera del rango de la muestra (${REFERENCIA.eloMin}-${REFERENCIA.eloMax}), así que tómalo con cautela.` : ''}` }) : '') +
    figura({ titulo: 'Tus costumbres frente a las de tus rivales', cuerpo: tabla(['Rasgo', 'Tú', 'Rivales', 'Lectura'], R.estilo.map(e => { const d = e.rival ? e.yo / e.rival - 1 : 0; return [`${e.n}${e.u ? ` <small>(${e.u})</small>` : ''}`, num(e.yo, e.dec), num(e.rival, e.dec), Math.abs(d) < 0.07 ? 'parecido' : mayus(d > 0 ? e.mas : e.menos)]; })) }));

  // ---------- Evolución
  const tr = R.tendencia;
  sec('evolucion', 'Evolución', Math.abs(tr.z) >= 2 ? `Estás ${tr.dif > 0 ? 'mejorando' : 'empeorando'}: tu ventaja de precisión sobre los rivales ha ${tr.dif > 0 ? 'subido' : 'bajado'} ${num(Math.abs(tr.dif))} puntos entre la primera y la segunda mitad de las partidas.` : 'Entre la primera y la segunda mitad de las partidas no hay un cambio de nivel demostrable.',
    (R.evolucion.length > 4 ? figura({ titulo: 'Precisión a lo largo de las partidas', sub: `Media móvil de ${R.ventana} partidas, de la más antigua a la más reciente`, leyenda: true, cuerpo: '<div class="lin" id="g-evo"></div>' }) : '') +
    figura({ titulo: 'Por ritmo de juego', cuerpo: tabla(['Ritmo', 'Partidas', 'Puntos', 'Precisión', 'Rivales', 'Último Elo'], R.ritmos.map(r => [RITMO[r.ritmo] ?? r.ritmo, r.n, pc(r.pct), pc(r.acc, 1), pc(r.accR, 1), r.elo ?? '–'])) }));

  sec('practica', 'Entrena con tus errores', `${R.ejercicios.length} posiciones de tus partidas en las que se te escapó algo importante. Si propones otra jugada, Stockfish la comprueba al momento.`, '<div id="ejercicios"></div>');

  const inv = [...R.ps].reverse();
  sec('partidas', 'Todas las partidas', 'Pulsa una para repasarla jugada a jugada.',
    `<div class="tabla alta"><table><thead><tr><th>Rival</th><th>Color</th><th>Resultado</th><th>Apertura</th><th class="num">Precisión</th><th class="num">Errores graves</th></tr></thead><tbody>${inv.map((p, k) => `<tr><td><button class="enlace" data-p="${k}">${esc(p.jugadores[1 - p.color])}</button>${p.rival.elo ? ` <small>${p.rival.elo}</small>` : ''}</td><td>${p.color ? 'Negras' : 'Blancas'}</td><td>${{ 1: 'Victoria', 0.5: 'Tablas', 0: 'Derrota' }[p.yo.puntos]}</td><td>${esc(p.familia)}</td><td class="num">${pc(p.yo.acc)}</td><td class="num">${p.yo.graves}</td></tr>`).join('')}</tbody></table></div>`);

  sec('metodo', 'Cómo está hecho', '',
    `<ul class="metodo"><li>Stockfish 19 (versión ligera) ha evaluado ${num(R.posiciones, 0)} posiciones en tu navegador. Las partidas y los resultados no salen de tu ordenador.</li>
    <li>Las evaluaciones se convierten en probabilidad de victoria con la fórmula de Lichess. Perder 5 puntos es una imprecisión; 10, un error; 20, un error grave. La precisión también sigue el método de Lichess, así que no coincidirá con la de chess.com.</li>
    <li>La certeza de cada diferencia se calcula repitiendo el estudio 400 veces con partidas tomadas al azar de las tuyas. «Clara» equivale a unas dos desviaciones típicas. Al mirar ${R.metricas.length} facetas a la vez, alguna «probable» puede ser casualidad.</li>
    <li>El tipo de error y el motivo táctico se deducen con reglas geométricas sobre la respuesta del motor. Aciertan en general, pero alguna etiqueta suelta puede ser discutible.</li>
    <li>La fórmula de probabilidad está ajustada con partidas rápidas de jugadores de nivel medio-alto; en otros niveles es una aproximación.</li></ul>`);

  raiz.innerHTML = `<nav class="indice" aria-label="Secciones"><a href="#resumen">Resumen</a>${S.map(s => `<a href="#${s.id}">${s.titulo}</a>`).join('')}</nav><div class="cuerpo">${cab}${S.map(s => s.html).join('')}</div>`.replace(/(\d) %/g, '$1\u00a0%');

  // ---------- Partes vivas
  const $ = s => raiz.querySelector(s);
  if ($('#g-radar')) radar($('#g-radar'), R.radar.map(m => ({ nombre: CORTO[m.id] ?? m.n, rel: m.rel, duda: m.certeza === 'nula', pista: `${m.n}\n${mayus(explica(m))}\n${num(Math.abs(m.rel), 0)} % ${m.rel >= 0 ? 'mejor' : 'peor'} que ellos; diferencia ${{ clara: 'clara', probable: 'probable', nula: 'no concluyente' }[m.certeza]}` })));
  if ($('#g-curva')) {
    const ys = R.curva.map(c => c.y), a = Math.max(0, Math.floor((Math.min(...ys, 45) - 2) / 5) * 5), b = Math.min(100, Math.ceil((Math.max(...ys, 55) + 2) / 5) * 5);
    lineas($('#g-curva'), { series: [{ c: 'yo', p: R.curva }], y: [a, b], ejeX: 'Jugada', fy: v => num(v, 0) + ' %', ref: { v: 50, n: 'igualdad, 50 %' }, pista: k => `Tras la jugada ${R.curva[k].x}\nProbabilidad de victoria: ${pc(R.curva[k].y, 1)}\n${R.curva[k].n} partidas` });
  }
  if ($('#g-reloj')) lineas($('#g-reloj'), { series: ['yo', 'rival'].map(q => ({ c: q, p: T.curva.map(c => ({ x: c.x, y: c[q] })) })), y: [0, Math.max(100, ...T.curva.flatMap(c => [c.yo, c.rival]))], ejeX: 'Jugada', fy: v => num(v, 0) + ' %', pista: k => `Jugada ${T.curva[k].x}\nTú: ${pc(T.curva[k].yo)}\nRivales: ${pc(T.curva[k].rival)}` });
  if ($('#g-evo')) {
    const E = R.evolucion, ys = E.flatMap(e => [e.yo, e.rival]);
    lineas($('#g-evo'), { series: ['yo', 'rival'].map(q => ({ c: q, p: E.map(e => ({ x: e.x, y: e[q] })) })), y: [Math.floor((Math.min(...ys) - 2) / 5) * 5, Math.min(100, Math.ceil((Math.max(...ys) + 2) / 5) * 5)], ejeX: 'Partida', fy: v => num(v, 0) + ' %', pista: k => `Hasta la partida ${E[k].x} (${new Date(E[k].p.ultimo * 1000).toLocaleDateString('es-ES')})\nTú: ${pc(E[k].yo, 1)}\nRivales: ${pc(E[k].rival, 1)}` });
  }
  R.repetidos.forEach((q, k) => {
    const c = $(`[data-rep="${k}"]`), { p, m } = q.malas[0];
    pinta(c, { fen: q.fen, negras: q.color === 1, flechas: [{ uci: q.jugadas[0].uci, c: 'mala' }, { uci: m.mejor, c: 'buena' }] });
    c.nextElementSibling.textContent = `${p.familia}, jugada ${m.n}. Has llegado ${q.veces} veces y has fallado ${q.malas.length}: ${q.jugadas.map(j => `${esp(j.san)} (${j.n})`).join(', ')}. Mejor ${variante(q.fen, p.evals[m.i].pv.slice(0, 3))}. Pierdes unos ${num(q.coste / q.malas.length, 0)} puntos cada vez.`;
  });
  const ej = ejercicios($('#ejercicios'), R, abrePartida);
  raiz.onclick = async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.p) abrePartida(inv[+b.dataset.p]);
    else if (b.dataset.plan) { const p = R.plan[+b.dataset.plan]; ej.practica(p.tipos, p.fase); }
    else if (b.classList.contains('imprime')) print();
    else if (b.classList.contains('copia')) {
      try { await navigator.clipboard.writeText(resumenTexto(R)); b.textContent = 'Resumen copiado'; } catch { b.textContent = 'El navegador no permite copiar'; }
      setTimeout(() => { b.textContent = 'Copiar resumen en texto'; }, 2500);
    }
  };
  const enl = new Map([...raiz.querySelectorAll('.indice a')].map(a => [a.hash.slice(1), a]));
  const obs = new IntersectionObserver(v => { for (const x of v) if (x.isIntersecting) { raiz.querySelector('.indice .act')?.classList.remove('act'); enl.get(x.target.id)?.classList.add('act'); } }, { rootMargin: '-15% 0px -75% 0px' });
  raiz.querySelectorAll('section').forEach(s => obs.observe(s));
}
