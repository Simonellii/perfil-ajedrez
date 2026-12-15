# Radiografía de tu ajedrez

Web estática que analiza tus partidas de chess.com (o un PGN) con Stockfish dentro del navegador
y hace un estudio completo de tu juego. No necesita servidor: cada visitante usa su propio ordenador.

## Probarla en tu ordenador
Doble clic en `iniciar.bat` (necesita Python). Se abre en http://localhost:8123

## Publicarla gratis (GitHub Pages)
1. Crea una cuenta en https://github.com y un repositorio **público** (por ejemplo `perfil-ajedrez`).
2. En el repositorio: *Add file > Upload files* y arrastra **todo el contenido** de esta carpeta. *Commit changes*.
3. *Settings > Pages > Source: Deploy from a branch > main / (root) > Save*.
4. En un par de minutos estará en `https://TU-USUARIO.github.io/perfil-ajedrez/`.

## Cómo está organizado
| Archivo | Qué hace |
|---|---|
| `js/partidas.js` | Baja las partidas de chess.com o lee el PGN |
| `js/motor.js` | Reparte las posiciones entre varios Stockfish y guarda lo analizado |
| `js/jugadas.js` | Mide lo que cuesta cada jugada y clasifica los errores |
| `js/perfil.js` | Estadística, comparación con los rivales, plan y textos |
| `js/informe.js`, `graficos.js`, `visor.js` | Lo que se ve |

## Licencia
Letra: Archivo (SIL OFL), en `fuente/`.

GPLv3 (la que exige Stockfish). Motor: Stockfish.js 19.0.2, https://github.com/nmrugg/stockfish.js
Reglas: chess.js (BSD-2). Piezas: cburnett (GPLv2+).
