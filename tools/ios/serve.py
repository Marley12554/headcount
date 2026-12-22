# Serves the game to the simulator, with a small script added to the page (to the copy sent, not the file) that reports what
# the page thinks is going on: its size, which way the phone is held, whether the turn prompt is up, how far it has loaded.
# usage: python3 serve.py <folder> <port> <log file>
import functools, http.server, json, sys, time
folder, port, log = sys.argv[1], int(sys.argv[2]), open(sys.argv[3], 'a', buffering=1)
PROBE = b'''<script>(() => { let last = '', t = performance.now();
const say = (o) => { try { navigator.sendBeacon('/report', JSON.stringify(o)); } catch (e) {} };
const look = () => { const g = (i) => document.getElementById(i), r = g('rotate'), l = g('loading'), c = document.querySelector('#game canvas'), n = performance.now();
  const s = { w: innerWidth, h: innerHeight, angle: screen.orientation ? screen.orientation.angle : window.orientation, prompt: r ? getComputedStyle(r).display !== 'none' : null, app: !!navigator.standalone,
    loading: l ? (l.classList.contains('hidden') ? 'done' : g('loadmsg').textContent || 'last step') : 'parsing', canvas: c ? c.clientWidth + 'x' + c.clientHeight : '' }, k = JSON.stringify(s);
  if (n - t > 400) say({ at: Math.round(n), stuckFor: Math.round(n - t) }); t = n;
  if (k !== last) { last = k; say({ at: Math.round(n), ...s }); } };
const ce = console.error; console.error = (...a) => { say({ error: a.map((e) => (e && e.stack ? e.name + ': ' + e.message + ' AT ' + e.stack.split('\\n').slice(0, 6).join(' < ') : String(e))).join(' ').slice(0, 900) }); ce.apply(console, a); };
addEventListener('webglcontextlost', () => say({ graphics: 'lost' }), true); addEventListener('webglcontextrestored', () => say({ graphics: 'back' }), true);
setInterval(look, 50); addEventListener('error', (e) => say({ error: e.message })); say({ start: navigator.userAgent }); })();</script>'''
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def note(self, s): log.write(f'{time.time():.2f} {s}\n')
    def do_GET(self):
        if self.path.split('?')[0] in ('/', '/index.html'):
            self.note('GET ' + self.path)
            b = open(folder + '/index.html', 'rb').read().replace(b'<body>', b'<body>' + PROBE, 1)
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        else: super().do_GET()
    def do_POST(self):
        self.note(self.rfile.read(min(int(self.headers.get('Content-Length', 0)), 4000)).decode('utf8', 'replace'))
        self.send_response(204); self.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=folder)).serve_forever()
