#!/usr/bin/env python3
"""Качва dist/site/ (страница за изтегляне + приложението) на FTP хостинга.

Употреба:
  python3 tools/deploy_ftp.py                      # пита за парола
  python3 tools/deploy_ftp.py --host kp.free.bg --user kp.free.bg --dir /

Паролата НЕ се записва в проекта. Взема се (по ред): от променливата FTP_PASSWORD, от Keychain
на macOS (запис „kp-free-bg“ за потребител „kp.free.bg“), иначе се пита в терминала.
Записване в Keychain (паролата се пише в терминала, не в командата):
  security add-generic-password -s kp-free-bg -a kp.free.bg -w
За друг сайт: --host, --user, --service (напр. endokp-free-bg) и по желание --no-pdf.
Опитва се защитена връзка (FTPS); ако хостингът не я поддържа, продължава с обикновен FTP
и предупреждава. С --check само се свързва и показва папката, без да качва нищо.
"""
import argparse
import getpass
import os
import subprocess
import sys
from ftplib import FTP, FTP_TLS, error_perm
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "dist" / "site"
MAX_BYTES = 2 * 1024 * 1024


def connect(host, user, password):
    try:
        ftp = FTP_TLS(host, timeout=30)
        ftp.login(user, password)
        ftp.prot_p()
        return ftp, True
    except Exception:
        ftp = FTP(host, timeout=30)
        ftp.login(user, password)
        return ftp, False


def keychain_password(user, service="kp-free-bg"):
    """Паролата от Keychain на macOS или None (не се отпечатва никъде)."""
    try:
        out = subprocess.run(["security", "find-generic-password", "-s", service, "-a", user, "-w"],
                             capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    return out.stdout.strip() or None if out.returncode == 0 else None


def upload(ftp, remote_dir, files):
    if remote_dir not in ("", "/"):
        ftp.cwd(remote_dir)
    for path in files:
        with open(path, "rb") as fh:
            ftp.storbinary(f"STOR {path.name}", fh)
        print(f"  качен: {path.name} ({path.stat().st_size / 1024:.0f} KB)")


def upload_pdfs(ftp, remote_dir, files):
    """Официалните PDF-и на пътеките отиват в подпапка pdf/ (създава се, ако я няма)."""
    if not files:
        return
    ftp.cwd(remote_dir if remote_dir not in ("", "/") else "/")
    try:
        ftp.mkd("pdf")
    except error_perm:
        pass  # вече съществува
    ftp.cwd("pdf")
    for path in files:
        with open(path, "rb") as fh:
            ftp.storbinary(f"STOR {path.name}", fh)
        print(f"  качен: pdf/{path.name} ({path.stat().st_size / 1024:.0f} KB)")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="kp.free.bg")
    ap.add_argument("--user", default="kp.free.bg")
    ap.add_argument("--dir", default="/", help="папка на сървъра (по подразбиране коренът)")
    ap.add_argument("--service", default="kp-free-bg", help="име на записа в Keychain за паролата (по подразбиране kp-free-bg)")
    ap.add_argument("--no-pdf", action="store_true", help="без папката pdf/ (напр. за втори сайт, който сочи към kp.free.bg)")
    ap.add_argument("--site-dir", default="site", help="папка в dist/ за качване (site или site-endo)")
    ap.add_argument("--check", action="store_true", help="само проба на връзката, без качване")
    args = ap.parse_args(argv)
    SITE = ROOT / "dist" / args.site_dir

    files = sorted(p for p in SITE.glob("*") if p.is_file()) if SITE.exists() else []
    if not files and not args.check:
        sys.exit("Няма dist/site/ – първо пуснете: .venv/bin/python tools/build.py")
    pdfs = sorted((SITE / "pdf").glob("*.pdf")) if (SITE / "pdf").exists() and not args.no_pdf else []
    for p in ([] if args.check else files + pdfs):
        if p.stat().st_size > MAX_BYTES:
            sys.exit(f"{p.name} е над 2 MB – хостингът ще го нулира. Не качвам.")

    if not args.check and args.site_dir == "site" and any("window.KP_SIGNAL = null;" in p.read_text(encoding="utf-8") for p in files if p.suffix == ".html"):
        sys.exit("Сглобено е без услугата за сигнали (няма ~/.config/kp-checker/signal.json). Не качвам – бутонът ще изчезне от сайта.")

    password = os.environ.get("FTP_PASSWORD") or keychain_password(args.user, args.service) \
        or getpass.getpass(f"Парола за {args.user}@{args.host}: ")
    try:
        ftp, secure = connect(args.host, args.user, password)
    except Exception as e:
        sys.exit(f"Неуспешна връзка/вход: {e}")
    if not secure:
        print("Забележка: хостингът не поддържа защитен FTP – паролата е изпратена в чист вид.")
    try:
        if args.check:
            print("Връзката е успешна. Съдържание на папката:")
            for name in ftp.nlst(args.dir if args.dir not in ("", "/") else "."):
                print("  ", name)
            return
        upload(ftp, args.dir, files)
        upload_pdfs(ftp, args.dir, pdfs)
    except error_perm as e:
        sys.exit(f"Грешка при качване: {e}")
    finally:
        try:
            ftp.quit()
        except Exception:
            pass
    print(f"Готово → https://{args.host}/")


if __name__ == "__main__":
    main()
