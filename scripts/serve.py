"""Local development server with caching disabled, so a normal reload always
shows the latest files.

  python scripts/serve.py [port]          this computer only (default 8080)
  python scripts/serve.py [port] --lan    also phones/laptops on the same Wi-Fi
"""
import http.server
import os
import socket
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128      # browsers fetch many modules at once; the default (5) refuses some
    daemon_threads = True


def lan_ip():
    """The address other devices on the Wi-Fi use to reach this computer."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('192.168.0.1', 9))   # no packet is sent; this only picks the outgoing interface
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    lan = '--lan' in sys.argv
    port = int(args[0]) if args else 8080
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    print(f'Serving on http://127.0.0.1:{port}  (no cache)', flush=True)
    if lan:
        print(f'Phones on the same Wi-Fi: http://{lan_ip() or "<this computer IP>"}:{port}/index.html', flush=True)
    Server(('0.0.0.0' if lan else '127.0.0.1', port), NoCacheHandler).serve_forever()
