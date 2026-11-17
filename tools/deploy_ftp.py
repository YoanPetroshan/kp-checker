#!/usr/bin/env python3
"""Качва dist/site/ (страница за изтегляне + приложението) на FTP хостинга.

Употреба:
  python3 tools/deploy_ftp.py                      # пита за парола
  python3 tools/deploy_ftp.py --host kp.free.bg --user kp.free.bg --dir /

Паролата НЕ се записва никъде: пита се при всяко пускане (или се взема от променливата
FTP_PASSWORD). Опитва се защитена връзка (FTPS); ако хостингът не я поддържа, продължава
с обикновен FTP и предупреждава.
"""
import argparse
import getpass
import os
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


def upload(ftp, remote_dir, files):
    if remote_dir not in ("", "/"):
        ftp.cwd(remote_dir)
    for path in files:
        with open(path, "rb") as fh:
            ftp.storbinary(f"STOR {path.name}", fh)
        print(f"  качен: {path.name} ({path.stat().st_size / 1024:.0f} KB)")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="kp.free.bg")
    ap.add_argument("--user", default="kp.free.bg")
    ap.add_argument("--dir", default="/", help="папка на сървъра (по подразбиране коренът)")
    args = ap.parse_args(argv)

    files = sorted(p for p in SITE.glob("*") if p.is_file()) if SITE.exists() else []
    if not files:
        sys.exit("Няма dist/site/ – първо пуснете: .venv/bin/python tools/build.py")
    for p in files:
        if p.stat().st_size > MAX_BYTES:
            sys.exit(f"{p.name} е над 2 MB – хостингът ще го нулира. Не качвам.")

    password = os.environ.get("FTP_PASSWORD") or getpass.getpass(f"Парола за {args.user}@{args.host}: ")
    try:
        ftp, secure = connect(args.host, args.user, password)
    except Exception as e:
        sys.exit(f"Неуспешна връзка/вход: {e}")
    if not secure:
        print("Забележка: хостингът не поддържа защитен FTP – паролата е изпратена в чист вид.")
    try:
        upload(ftp, args.dir, files)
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
