#!/usr/bin/env python3
"""
Script de correção global — Integração de Salvar / Exportar / Abrir dos apps CraftSuite (Rust/WASM)
com o modal de Workspace do Saci (/home/<usuario>/Workspace).

USO (quando quiser aplicar):
  # Aplicar em todos os apps instalados (ex.: dentro da VM ou em /usr/tribo/apps):
  python3 corrigir-salvar-craft.py --apps-dir /usr/tribo/apps

  # Aplicar nos pacotes .zip locais em /storage/fast/Linux/tribo-os:
  python3 corrigir-salvar-craft.py --zips-root /storage/fast/Linux/tribo-os

  # Simular sem alterar nada:
  python3 corrigir-salvar-craft.py --zips-root /storage/fast/Linux/tribo-os --dry-run
"""
from __future__ import annotations

import argparse
import pathlib
import tempfile
import zipfile

MARKER = "/* TRIBO-CRAFT-BLOB-SAVE-INTERCEPTOR-V2 */"

INJECTED_JS = r"""
/* TRIBO-CRAFT-BLOB-SAVE-INTERCEPTOR-V2 */
(function installTriboCraftFrameInterceptor() {
  const craftFrame = document.getElementById('craft-frame');
  if (!craftFrame) return;
  const appId = (window.TRIBO_CRAFT_CONFIG && window.TRIBO_CRAFT_CONFIG.appId) || 'vectorcraft';

  function hookFrameWindow() {
    let win;
    try {
      win = craftFrame.contentWindow;
      if (!win || win.__triboSaveHookedV2) return;
      win.__triboSaveHookedV2 = true;
    } catch {
      return;
    }

    const blobMap = new Map();
    const origCreate = win.URL && win.URL.createObjectURL ? win.URL.createObjectURL.bind(win.URL) : null;
    if (origCreate) {
      win.URL.createObjectURL = function (obj) {
        const url = origCreate(obj);
        if (obj instanceof win.Blob || (obj && typeof obj.arrayBuffer === 'function')) {
          blobMap.set(url, obj);
        }
        return url;
      };
    }

    const origClick = win.HTMLAnchorElement && win.HTMLAnchorElement.prototype.click;
    if (origClick) {
      win.HTMLAnchorElement.prototype.click = function () {
        try {
          if (this.hasAttribute('download') && this.href && this.href.startsWith('blob:')) {
            const blob = blobMap.get(this.href);
            const suggestedName = this.getAttribute('download') || 'arquivo-craft.bin';
            if (blob) {
              blob.arrayBuffer().then((buf) => {
                window.postMessage({
                  type: `${appId}:save`,
                  name: suggestedName,
                  bytes: new Uint8Array(buf)
                }, window.location.origin);
              }).catch(() => origClick.call(this));
              return;
            }
          }
        } catch {}
        return origClick.call(this);
      };
    }

    // Intercepta showSaveFilePicker se o app WASM usar File System Access API
    win.showSaveFilePicker = async function (opts) {
      const suggested = (opts && opts.suggestedName) || 'documento-craft.bin';
      const chunks = [];
      return {
        name: suggested,
        async createWritable() {
          return {
            async write(data) {
              if (data instanceof Uint8Array) chunks.push(data);
              else if (data instanceof ArrayBuffer) chunks.push(new Uint8Array(data));
              else if (data && typeof data.arrayBuffer === 'function') chunks.push(new Uint8Array(await data.arrayBuffer()));
              else if (typeof data === 'string') chunks.push(new TextEncoder().encode(data));
            },
            async close() {
              const total = chunks.reduce((a, b) => a + b.byteLength, 0);
              const merged = new Uint8Array(total);
              let off = 0;
              for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
              window.postMessage({ type: `${appId}:save`, name: suggested, bytes: merged }, window.location.origin);
            }
          };
        }
      };
    };

    // Intercepta cliques em <input type="file"> dentro do iframe WASM para abrir o Workspace do Saci
    win.document.addEventListener('click', (evt) => {
      const inp = evt.target && evt.target.closest ? evt.target.closest('input[type="file"]') : null;
      if (!inp || inp.dataset.triboBypass) return;
      evt.preventDefault();
      evt.stopImmediatePropagation();
      window.postMessage({ type: 'tribo:craft-request-open' }, window.location.origin);
    }, true);
  }

  craftFrame.addEventListener('load', hookFrameWindow);
  hookFrameWindow();
})();
"""


def patch_js_text(text: str) -> tuple[str, bool]:
    if MARKER in text:
        return text, False
    old_marker = "/* TRIBO-CRAFT-BLOB-SAVE-INTERCEPTOR-V1 */"
    if old_marker in text:
        text = text.split(old_marker)[0]
    return text.rstrip() + "\n" + INJECTED_JS + "\n", True


def patch_apps_dir(apps_dir: pathlib.Path, dry_run: bool) -> int:
    changed = 0
    for js in sorted(apps_dir.glob("*/tribo-craft-host.js")):
        raw = js.read_text(encoding="utf-8", errors="ignore")
        new_txt, did = patch_js_text(raw)
        if did:
            print(f"{'[DRY]' if dry_run else '[OK]'} {js}")
            if not dry_run:
                js.write_text(new_txt, encoding="utf-8")
            changed += 1
    return changed


def patch_zips_root(zips_root: pathlib.Path, dry_run: bool) -> int:
    changed = 0
    for zp in sorted(zips_root.glob("tribo-*craft*/pacotes/*.zip")):
        with zipfile.ZipFile(zp, "r") as zin:
            if "tribo-craft-host.js" not in zin.namelist():
                continue
            raw = zin.read("tribo-craft-host.js").decode("utf-8", errors="ignore")
            new_txt, did = patch_js_text(raw)
            if not did:
                continue
            print(f"{'[DRY]' if dry_run else '[OK]'} {zp}")
            if not dry_run:
                with tempfile.NamedTemporaryFile(dir=zp.parent, delete=False, suffix=".zip") as tmp:
                    tmp_path = pathlib.Path(tmp.name)
                try:
                    with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_DEFLATED) as zout:
                        for info in zin.infolist():
                            data = new_txt.encode("utf-8") if info.filename == "tribo-craft-host.js" else zin.read(info.filename)
                            zout.writestr(info, data)
                    tmp_path.replace(zp)
                finally:
                    tmp_path.unlink(missing_ok=True)
            changed += 1
    return changed


def main() -> None:
    ap = argparse.ArgumentParser(description="Aplica interceptor de Salvar/Abrir no Workspace em todos os apps Craft.")
    ap.add_argument("--apps-dir", type=pathlib.Path, help="Diretório de apps instalados (ex.: /usr/tribo/apps)")
    ap.add_argument("--zips-root", type=pathlib.Path, help="Raiz dos repositórios Craft (ex.: /storage/fast/Linux/tribo-os)")
    ap.add_argument("--dry-run", action="store_true", help="Apenas listar o que seria alterado")
    args = ap.parse_args()

    total = 0
    if args.apps_dir:
        total += patch_apps_dir(args.apps_dir, args.dry_run)
    if args.zips_root:
        total += patch_zips_root(args.zips_root, args.dry_run)
    if not args.apps_dir and not args.zips_root:
        ap.print_help()
        return
    print(f"Total de apps Craft {'que seriam atualizados' if args.dry_run else 'atualizados'}: {total}")


if __name__ == "__main__":
    main()
