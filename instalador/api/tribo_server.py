"""One ASGI application, one event loop and one set of session and package locks."""
import asyncio
import contextlib
import signal
import uvicorn
from main import app


class Listener(uvicorn.Server):
    # The supervisor owns SIGTERM and SIGINT across all listeners.
    def install_signal_handlers(self):
        pass

    def capture_signals(self):
        return contextlib.nullcontext()


async def run():
    from tribo_speech import warmup, ROOT
    import threading
    if (ROOT/'tribo_piper.so').is_file():
        threading.Thread(target=warmup,daemon=True).start()
    loop = asyncio.get_running_loop()
    stopping = asyncio.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stopping.set)
    servers = []
    for port in (8000, 8445, 8443, 8446):
        tls = {} if port == 8000 else dict(
            ssl_keyfile='/var/db/tribo-lan/key.pem',
            ssl_certfile='/var/db/tribo-lan/cert.pem',
            ws_max_size=65536, lifespan='off')
        servers.append(Listener(uvicorn.Config(app, host='0.0.0.0', port=port,
                                              proxy_headers=False, **tls)))
    jobs = [asyncio.create_task(server.serve()) for server in servers]
    await asyncio.wait([*jobs, asyncio.create_task(stopping.wait())],
                       return_when=asyncio.FIRST_COMPLETED)
    for server in servers:
        server.should_exit = True
    await asyncio.gather(*jobs)


if __name__ == '__main__':
    asyncio.run(run())
