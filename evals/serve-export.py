"""Serve the exported Expo single-page app with browser route fallback on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / "mobile-app" / "dist"


class ExpoHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if not Path(path).suffix and not Path(self.translate_path(path)).is_file():
            self.path = "/index.html"
        super().do_GET()


if __name__ == "__main__":
    if not (ROOT / "index.html").is_file():
        raise SystemExit("Run npm --prefix mobile-app run export:web first")
    ThreadingHTTPServer(("127.0.0.1", 8081), partial(ExpoHandler, directory=ROOT)).serve_forever()
