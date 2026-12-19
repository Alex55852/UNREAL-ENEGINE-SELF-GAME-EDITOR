export interface UE5LiveContext {
  projectName?: string;
  projectDir?: string;
  engineVersion?: string;
  levelName?: string;
  selectedActors?: string[];
  assets?: string[];
}

export const UE5_LIVE_AGENT_BRIDGE_PY = `import io
import json
import os
import queue
import threading
import traceback
from contextlib import redirect_stdout, redirect_stderr
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import unreal

HOST = "127.0.0.1"
PORT = 30015

_task_queue = queue.Queue()
_tick_handle = None
_server = None


def _run_on_main_thread(fn, timeout=30.0):
    done = threading.Event()
    box = {}

    def _job():
        try:
            box["result"] = fn()
        except Exception as exc:
            box["error"] = f"{exc}\\n{traceback.format_exc()}"
        finally:
            done.set()

    _task_queue.put(_job)
    if not done.wait(timeout):
        raise TimeoutError("Timed out waiting for Unreal main thread.")
    if "error" in box:
        raise RuntimeError(box["error"])
    return box.get("result")


def _tick_callback(delta_time):
    while not _task_queue.empty():
        try:
            job = _task_queue.get_nowait()
        except queue.Empty:
            break
        job()


def _get_status():
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    selected = [a.get_actor_label() for a in actor_sub.get_selected_level_actors()]
    world = unreal.EditorLevelLibrary.get_editor_world()
    project_dir = unreal.Paths.project_dir()
    project_file = unreal.Paths.get_project_file_path()
    project_name = os.path.splitext(os.path.basename(project_file))[0] if project_file else "UnknownProject"
    return {
        "ok": True,
        "engineVersion": unreal.SystemLibrary.get_engine_version(),
        "projectName": project_name,
        "projectDir": project_dir,
        "levelName": world.get_name() if world else "Unknown",
        "selectedActors": selected[:40],
        "actorCount": len(actor_sub.get_all_level_actors()),
    }


def _list_assets(folder="/Game"):
    assets = unreal.EditorAssetLibrary.list_assets(folder, recursive=True, include_folder=False)
    return {"ok": True, "folder": folder, "assets": [str(a) for a in assets[:200]]}


def _exec_python(code_str, tx_name="AI Agent Action"):
    out_buf = io.StringIO()
    err_buf = io.StringIO()
    with unreal.ScopedEditorTransaction(tx_name):
        with redirect_stdout(out_buf), redirect_stderr(err_buf):
            ns = {"unreal": unreal}
            exec(compile(code_str, "<ai_ue5_agent>", "exec"), ns)
    return {
        "ok": True,
        "stdout": out_buf.getvalue(),
        "stderr": err_buf.getvalue(),
    }


def _write_source_file(rel_path, content):
    project_dir = unreal.Paths.project_dir()
    safe_rel = rel_path.replace("\\\\", "/").lstrip("/")
    if ".." in safe_rel.split("/"):
        raise ValueError("Invalid relative path.")
    target = os.path.join(project_dir, "Source", safe_rel)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w", encoding="utf-8") as f:
        f.write(content)
    unreal.log(f"[UE5 AI Bridge] Wrote source file: {target}")
    return {"ok": True, "path": target}


class AgentHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        try:
            if parsed.path == "/status":
                self._send_json(200, _run_on_main_thread(_get_status))
            elif parsed.path == "/assets":
                qs = parse_qs(parsed.query)
                folder = qs.get("path", ["/Game"])[0]
                self._send_json(200, _run_on_main_thread(lambda: _list_assets(folder)))
            else:
                self._send_json(404, {"ok": False, "error": "Unknown route"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        data = json.loads(raw or "{}")
        try:
            if parsed.path == "/exec":
                code = data.get("code", "")
                label = data.get("label", "AI Agent Action")
                self._send_json(200, _run_on_main_thread(lambda: _exec_python(code, label)))
            elif parsed.path == "/write-source":
                rel_path = data.get("relativePath", "")
                content = data.get("content", "")
                self._send_json(200, _run_on_main_thread(lambda: _write_source_file(rel_path, content)))
            else:
                self._send_json(404, {"ok": False, "error": "Unknown route"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def log_message(self, format, *args):
        return


def start_bridge():
    global _tick_handle, _server
    if _tick_handle is None:
        _tick_handle = unreal.register_slate_post_tick_callback(_tick_callback)
    if _server is None:
        _server = ThreadingHTTPServer((HOST, PORT), AgentHandler)
        t = threading.Thread(target=_server.serve_forever, daemon=True)
        t.start()
    unreal.log(f"[UE5 AI Bridge] Live full-access server running at http://{HOST}:{PORT}")


start_bridge()
`;
