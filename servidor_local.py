"""Sirve la web en este ordenador para probarla: http://localhost:8123"""
import http.server
import os
import sys
import webbrowser

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Servidor(http.server.SimpleHTTPRequestHandler):
    # En Windows el registro a veces asigna tipos incorrectos a .js y .wasm
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


servidor = http.server.ThreadingHTTPServer(('127.0.0.1', 8123), Servidor)
print('Web en marcha en http://localhost:8123  (cierra esta ventana para pararla)')
if '--sin-navegador' not in sys.argv:
    webbrowser.open('http://localhost:8123')
servidor.serve_forever()
