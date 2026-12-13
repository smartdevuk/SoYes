"""Serve the static fixtures locally with the byte ranges used by mobile video."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading


class TestServer(ThreadingHTTPServer):
    request_queue_size = 64


class StaticSite(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript', '.vtt': 'text/vtt',
        '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.webp': 'image/webp',
    }

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_head(self):
        file = Path(self.translate_path(self.path))
        self.length = None
        header = self.headers.get('Range', '')
        if not header.startswith('bytes=') or not file.is_file():
            return super().send_head()

        size = file.stat().st_size
        try:
            left, right = header[6:].split('-')
            start = int(left) if left else max(0, size - int(right))
            end = min(size - 1, int(right)) if left and right else size - 1
            if not 0 <= start <= end:
                raise ValueError
        except ValueError:
            return self.send_error(416)

        self.length = end - start + 1
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(str(file)))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(self.length))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.end_headers()
        reader = file.open('rb')
        reader.seek(start)
        return reader

    def copyfile(self, reader, out):
        try:
            if self.length is None:
                return super().copyfile(reader, out)
            out.write(reader.read(self.length))
        except ConnectionError:
            # WebKit may cancel its range probe and open another connection.
            pass


@contextmanager
def site(path):
    handler = partial(StaticSite, directory=path)
    with TestServer(('127.0.0.1', 0), handler) as http:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{http.server_port}'
        finally:
            http.shutdown()
