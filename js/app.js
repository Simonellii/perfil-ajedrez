import { descarga, importaPGN } from './partidas.js';
import { analizaPartidas, NIVELES } from './motor.js';
import { estudiaPartida } from './jugadas.js';
import { creaPerfil } from './perfil.js';
import { pintaInforme } from './informe.js';
import { demo, para, enDirecto } from './radio.js';

const $ = s => document.querySelector(s);
const form = $('#form'), nucleos = navigator.hardwareConcurrency || 4;
const MOTORES = { suave: Math.max(1, Math.floor(nucleos / 4)), medio: Math.max(1, Math.floor(nucleos / 2)), alto: Math.max(1, nucleos - 1) };

const vista = v => { document.body.dataset.vista = v; scrollTo(0, 0); if (v === 'inicio') demo(); else if (v === 'informe') para(); };
const error = t => { $('#error').textContent = t; $('#error').hidden = !t; };
const tiempo = s => (s < 60 ? 'menos de un minuto' : s < 3600 ? `unos ${Math.round(s / 60)} min` : `unas ${(s / 3600).toLocaleString('es-ES', { maximumFractionDigits: 1 })} h`);
const progreso = (titulo, detalle, frac) => { $('#p-titulo').textContent = titulo; $('#p-detalle').textContent = detalle; const b = $('#p-barra'); if (frac === null) b.removeAttribute('value'); else b.value = frac; };

try { form.usuario.value = localStorage.getItem('usuario') ?? ''; } catch { /* sin almacenamiento */ }
form.origen.forEach(r => { r.onchange = () => { form.dataset.origen = form.origen.value; }; });
form.dataset.origen = form.origen.value;

// Tiempo previsto: con la velocidad medida aquí la última vez o, si no hay, con una típica.
function estima() {
  const m = MOTORES[form.potencia.value], cuantas = +form.cuantas.value, nodos = NIVELES[form.nivel.value].nodos;
  let porMotor = 0;
  try { porMotor = +localStorage.getItem(`velocidad-${m}`); } catch { /* sin almacenamiento */ }
  const fisicos = Math.max(1, nucleos / 2), total = porMotor || 400000 * Math.min(m, fisicos) + 100000 * Math.max(0, m - fisicos);
  $('#estimacion').textContent = `Tardará ${tiempo((cuantas * 72 * nodos) / total)} con ${m} ${m === 1 ? 'motor' : 'motores'} en tu ordenador. Las partidas ya analizadas no se repiten. ${form.origen.value === 'pgn' ? 'No se envía nada a ningún sitio.' : 'Solo se envía tu usuario a chess.com.'}`;
}
form.addEventListener('change', estima);
estima();

let control = null;
$('#parar').onclick = () => control?.abort();
$('#otro').onclick = () => vista('inicio');
addEventListener('beforeunload', e => { if (document.body.dataset.vista === 'progreso') e.preventDefault(); });

form.onsubmit = async ev => {
  ev.preventDefault();
  error('');
  const usuario = form.usuario.value.trim(), cuantas = +form.cuantas.value, nivel = NIVELES[form.nivel.value];
  const ritmos = [...form.ritmo].filter(c => c.checked).map(c => c.value), porPGN = form.origen.value === 'pgn';
  if (!porPGN && !ritmos.length) return error('Marca al menos un ritmo de juego.');
  if (porPGN && !form.pgn.files.length) return error('Elige un archivo PGN.');
  try { localStorage.setItem('usuario', usuario); } catch { /* sin almacenamiento */ }

  control = new AbortController();
  const { signal: senal } = control;
  let bloqueo = null, ritmo = 0;
  vista('progreso');
  $('#parar').textContent = 'Cancelar';
  try {
    progreso('Buscando tus partidas', '', null);
    const avance = n => progreso('Buscando tus partidas', `${n} de ${cuantas}`, n / cuantas);
    let partidas;
    if (porPGN) {
      const textos = await Promise.all([...form.pgn.files].map(f => f.text()));
      partidas = await importaPGN(textos.join('\n\n'), usuario, { cuantas, avance });
    } else partidas = await descarga(usuario, { cuantas, ritmos, avance, senal });
    if (!partidas.length) throw new Error('No hay partidas que cumplan esos filtros (hacen falta al menos 5 jugadas por bando).');

    $('#parar').textContent = 'Parar y ver el informe con lo que haya';
    progreso('Arrancando Stockfish', `${partidas.length} partidas`, null);
    bloqueo = await navigator.wakeLock?.request('screen').catch(() => null);
    await analizaPartidas(partidas, {
      nodos: nivel.nodos, motores: MOTORES[form.potencia.value], senal,
      avance: a => {
        if (a.ahora) enDirecto(a.ahora.p, a.ahora.i);
        if (a.posHechas > 400) ritmo = (a.posHechas * nivel.nodos) / a.seg;
        const queda = a.posHechas > 40 ? ` Falta${a.seg / a.posHechas * (a.posTotal - a.posHechas) < 60 ? '' : 'n'} ${tiempo((a.seg / a.posHechas) * (a.posTotal - a.posHechas))}.` : '';
        progreso('Stockfish está analizando', `${a.hechas} de ${a.total} partidas.${queda}${a.deCache ? ` ${a.deCache} ya estaban analizadas.` : ''}`, a.posTotal ? (a.posHechas + a.deCache * 70) / (a.posTotal + a.deCache * 70) : 1);
      },
    });
    if (ritmo) { try { localStorage.setItem(`velocidad-${MOTORES[form.potencia.value]}`, Math.round(ritmo)); } catch { /* sin almacenamiento */ } estima(); }
    const listas = partidas.filter(p => p.evals);
    if (!listas.length) throw new Error('Has parado antes de que terminara la primera partida.');
    progreso('Preparando el informe', '', null);
    await new Promise(r => setTimeout(r, 30));
    listas.forEach(estudiaPartida);
    const perfil = creaPerfil(usuario, listas);
    vista('informe');
    pintaInforme($('#informe'), perfil, partidas.length - listas.length);
  } catch (e) {
    vista('inicio');
    if (e.name !== 'AbortError') { console.error(e); error(e.message || 'Algo ha fallado.'); }
  } finally {
    bloqueo?.release?.();
    control = null;
  }
};

vista('inicio');
