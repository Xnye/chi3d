#!/usr/bin/env python3
"""Lightweight local preview server for chi3d plugin UI."""

from __future__ import annotations

import argparse
import functools
import http.server
import mimetypes
import pathlib
import socketserver
import urllib.parse

ROOT_DIR = pathlib.Path(__file__).resolve().parent

BRIDGE_INJECT = (
    "<script>"
    "if (window.parent && window.parent.__REVERIE_MOCK__) {"
    "  window.reverie = window.parent.__REVERIE_MOCK__;"
    "}"
    "if (window.parent && window.parent.__REVERIE_APPLY_THEME__) {"
    "  window.parent.__REVERIE_APPLY_THEME__(document);"
    "}"
    "</script>"
)


class PreviewHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".glb": "model/gltf-binary",
        ".vrm": "model/gltf-binary",
        ".bin": "application/octet-stream",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("", "/"):
            self.send_response(302)
            self.send_header("Location", "/preview.html")
            self.end_headers()
            return

        if parsed.path == "/plugin/ui/studio.html":
            qs = urllib.parse.parse_qs(parsed.query)
            if qs.get("preview") == ["1"]:
                studio_path = ROOT_DIR / "plugin" / "ui" / "studio.html"
                if studio_path.is_file():
                    html = studio_path.read_text(encoding="utf-8")
                    if "<head>" in html:
                        html = html.replace("<head>", "<head>\n  " + BRIDGE_INJECT, 1)
                    else:
                        html = BRIDGE_INJECT + html
                    body = html.encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return

        super().do_GET()

    def guess_type(self, path: str) -> str:
        ctype, _ = mimetypes.guess_type(path)
        if path.endswith(".js") or path.endswith(".mjs"):
            return "application/javascript; charset=utf-8"
        return ctype or "application/octet-stream"

    def log_message(self, format: str, *args: object) -> None:
        # Keep daemon logs concise
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> None:
    parser = argparse.ArgumentParser(description="Local preview server for chi3d")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8340)
    args = parser.parse_args()

    handler = functools.partial(PreviewHandler, directory=str(ROOT_DIR))
    with ThreadingHTTPServer((args.host, args.port), handler) as httpd:
        print(f"chi3d preview running at http://{args.host}:{args.port}/preview.html", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
