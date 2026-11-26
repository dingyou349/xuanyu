"""Serve the installed reference build with a queue sized for browser preloads."""
import functools
import http.server
import os
from pathlib import Path

root = Path(os.environ['LOCALAPPDATA']) / 'Programs/Horosa/resources/rt/rt/bundle/dist-file'
port = int(os.environ.get('HOROSA_REFERENCE_PORT', '8003'))

class ReferenceServer(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
ReferenceServer(('127.0.0.1', port), handler).serve_forever()
