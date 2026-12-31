"""Launch a loopback-only demo and open the browser after the app responds."""

import socket
import threading
import time
import webbrowser
from urllib.request import urlopen

import uvicorn

from app.main import app


def open_when_ready(url):
    for _ in range(60):
        try:
            with urlopen(url, timeout=0.6) as response:
                if response.status == 200:
                    webbrowser.open_new_tab(url)
                    return
        except OSError:
            time.sleep(0.2)


if __name__ == "__main__":
    host = "127.0.0.1"
    with socket.socket() as sock:
        try:
            sock.bind((host, 8000))
        except OSError:
            sock.bind((host, 0))
        port = sock.getsockname()[1]
        url = f"http://{host}:{port}/"
        print("NagarPulse is starting at " + url + "  -  Press Ctrl+C to stop.")
        threading.Thread(target=open_when_ready, args=(url,), daemon=True).start()
        uvicorn.Server(uvicorn.Config(app, host=host, port=port)).run(sockets=[sock])
