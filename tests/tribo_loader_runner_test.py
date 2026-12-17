"""Testes simulados para tribo_loader (auto-descoberta + isolamento) e tribo_runner."""
import json
import sys
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException

import tribo_loader
import tribo_runner


def test_dynamic_loader_and_isolation():
    with tempfile.TemporaryDirectory() as tmp:
        apps = Path(tmp) / "apps"
        apps.mkdir()

        # App novo no layout unificado (app.json + frontend/ + backend/router.py)
        hello = apps / "hello-app"
        (hello / "frontend").mkdir(parents=True)
        (hello / "backend").mkdir(parents=True)
        (hello / "app.json").write_text(json.dumps({"nome": "Hello App", "versao": "0.1.0"}))
        (hello / "frontend" / "index.html").write_text("<h1>Hello Tribo</h1>")
        (hello / "frontend" / ".secret").write_text("hidden")
        (hello / "backend" / "router.py").write_text(
            "from fastapi import APIRouter\nrouter = APIRouter()\n@router.get('/ping')\ndef ping(): return {'ok': True}\n"
        )

        found = tribo_loader.discover_apps(apps)
        assert len(found) == 1
        assert found[0]["slug"] == "hello-app"
        assert found[0]["layout"] == "tribo-v2"
        assert found[0]["frontend_url"] == "/apps/hello-app/"
        assert found[0]["backend_entry"] == "backend.router:router"

        resp = tribo_loader.serve_dynamic_frontend("hello-app", "index.html", root=apps)
        assert Path(resp.path).read_text() == "<h1>Hello Tribo</h1>"

        # Bloqueio de dotfiles e path traversal
        for bad in (".secret", "../app.json"):
            try:
                tribo_loader.serve_dynamic_frontend("hello-app", bad, root=apps)
                raise AssertionError(f"Deveria bloquear {bad}")
            except HTTPException as exc:
                assert exc.status_code == 404

        # Isolamento de falhas no autoload_core_routes
        routes_dir = Path(tmp) / "routes"
        routes_dir.mkdir()
        (routes_dir / "good.py").write_text(
            "from fastapi import APIRouter\nrouter = APIRouter(prefix='/api/good')\n@router.get('/ping')\ndef ok(): return {'ok': True}\n"
        )
        (routes_dir / "broken.py").write_text("def syntax_error(:\n")

        app = FastAPI()
        report = tribo_loader.autoload_core_routes(app, routes_dir)
        by_name = {r["arquivo"]: r["estado"] for r in report}
        assert by_name == {"broken.py": "erro", "good.py": "ok"}
        assert "/api/good/ping" in app.openapi()["paths"]
    print("OK: tribo_loader (descoberta dinâmica, segurança e isolamento de falhas)")


def test_git_runner_lifecycle():
    with tempfile.TemporaryDirectory() as tmp:
        apps = Path(tmp) / "apps"
        logs = Path(tmp) / "logs"
        apps.mkdir()
        tribo_runner.APPS_DIR = apps
        tribo_runner.LOGS_DIR = logs
        tribo_runner.check_local = lambda req: None

        # Simula um app já clonado em /usr/tribo/apps/demo-web/repo
        slug = "demo-web"
        repo = apps / slug / "repo"
        repo.mkdir(parents=True)
        (repo / "index.html").write_text("<h2>App Node/Web Local</h2>")
        port = tribo_runner._pick_free_port()
        (apps / slug / "app.json").write_text(json.dumps({
            "schema": 2, "slug": slug, "nome": "Demo Web", "runtime": "git-web", "port": port
        }))

        class FakeReq:
            class Client:
                host = "127.0.0.1"
            client = Client()
            headers = {"origin": "http://127.0.0.1:8000"}
            class Url:
                scheme = "http"
                netloc = "127.0.0.1:8000"
            url = Url()
            state = type("S", (), {})()

        req = FakeReq()
        cfg = tribo_runner.ConfigureRequest(
            nome="Demo Web",
            custom_command=f"{sys.executable} -m http.server $PORT --bind 127.0.0.1",
            port=port,
        )
        res = tribo_runner.configure_app(slug, cfg, req)
        assert res["ok"] and (apps / slug / "start.sh").is_file()
        assert (apps / slug / "frontend" / "index.html").is_file()

        started = tribo_runner.start_app(slug, req)
        assert started["ok"] and tribo_runner._port_open(port)

        listed = tribo_runner.list_git_apps(req)
        assert len(listed["apps"]) == 1 and listed["apps"][0]["rodando"] is True

        tribo_runner.stop_app(slug, req)
        assert not tribo_runner._is_running(slug, port)
    print("OK: tribo_runner (configure, start, porta ativa, list e stop)")


if __name__ == "__main__":
    test_dynamic_loader_and_isolation()
    test_git_runner_lifecycle()
