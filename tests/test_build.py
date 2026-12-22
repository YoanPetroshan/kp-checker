import base64
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402
import build_memes  # noqa: E402
import deploy_ftp  # noqa: E402,F401

HEADER_P = ["КП", "Дни", "Изискване", "Ключове", "Брой", "Тип", "Бележка", "Ръчна проверка", "Зависи от", "Числова проверка"]


def make_xlsx(dictionary_rows, pathway_rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Речник"
    ws.append(["Ключ", "Термин", "Режим"])
    for r in dictionary_rows:
        ws.append(list(r))
    wp = wb.create_sheet("Пътеки")
    wp.append(HEADER_P)
    for r in pathway_rows:
        wp.append(list(r))
    path = Path(tempfile.mkdtemp()) / "t.xlsx"
    wb.save(path)
    return path


class LoadConfigTest(unittest.TestCase):
    def test_happy_path_groups_and_trims(self):
        p = make_xlsx(
            [("Рентген", "Рентгенография на торакс "), ("Рентген", "Рентгенография на гръден кош"), ("ЕКГ", "ЕКГ")],
            [("КП 1", "3 дни", "ЕКГ (2 бр.)", "ЕКГ", 2, "задължително", ""),
             ("КП 1", None, None, "Рентген", None, None, None)],
        )
        cfg = build.load_config(p)
        self.assertEqual(cfg["dictionary"]["Рентген"], {"mode": "any", "terms": ["Рентгенография на торакс", "Рентгенография на гръден кош"]})
        kp = cfg["pathways"][0]
        self.assertEqual(kp["id"], "КП 1")
        self.assertEqual(kp["days"], "3 дни")
        self.assertEqual(kp["requirements"][0], {"label": "ЕКГ (2 бр.)", "keys": ["ЕКГ"], "count": 2, "type": "задължително", "note": "", "manualCheck": False, "dependsOnKeys": []})
        self.assertEqual(kp["requirements"][1], {"label": "Рентген", "keys": ["Рентген"], "count": 1, "type": "задължително", "note": "", "manualCheck": False, "dependsOnKeys": []})

    def test_manual_check_column_parsed(self):
        p = make_xlsx(
            [("Урокултура", "Посявка на урина")],
            [("КП 1", "", "Урокултура", "Урокултура", 1, "задължително", "До 48 часа", "да")],
        )
        req = build.load_config(p)["pathways"][0]["requirements"][0]
        self.assertEqual(req["manualCheck"], True)

    def test_depends_on_keys_parsed(self):
        p = make_xlsx(
            [("ФГС с биопсия", "ФГС с биопсия"), ("Ендоскопска биопсия", "Ендоскопска биопсия")],
            [("КП 1", "", "Патом. изследване", "Ендоскопска биопсия", 1, "задължително", "", "", "ФГС с биопсия")],
        )
        req = build.load_config(p)["pathways"][0]["requirements"][0]
        self.assertEqual(req["dependsOnKeys"], ["ФГС с биопсия"])

    def test_value_check_parsed(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "Захар <12", "", 1, "задължително", "", "", "", "Глюкоза < 12")],
        )
        req = build.load_config(p)["pathways"][0]["requirements"][0]
        self.assertEqual(req["valueCheck"], {"measure": "glucose", "op": "<", "limit": 12.0})

    def test_value_check_bad_format_reports_row(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "X", "", 1, "задължително", "", "", "", "Натрий > 3")],
        )
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("ред 2", str(ctx.exception))
        self.assertIn("Числова проверка", str(ctx.exception))

    def test_depends_on_unknown_key_reports_row(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "X", "ЕКГ", 1, "задължително", "", "", "Непознат")],
        )
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        msg = str(ctx.exception)
        self.assertIn("ред 2", msg)
        self.assertIn("Зависи от", msg)
        self.assertIn("Непознат", msg)

    def test_mode_all_if_any_row_says_all(self):
        p = make_xlsx(
            [("ПКК", "Левкоцити (WBC)", "всички"), ("ПКК", "Еритроцити (RBC)", None), ("ЕКГ", "ЕКГ", "някой")],
            [("КП 1", "", "ПКК", "ПКК", 1, "задължително", "")],
        )
        d = build.load_config(p)["dictionary"]
        self.assertEqual(d["ПКК"], {"mode": "all", "terms": ["Левкоцити (WBC)", "Еритроцити (RBC)"]})
        self.assertEqual(d["ЕКГ"]["mode"], "any")

    def test_bad_mode(self):
        p = make_xlsx([("ЕКГ", "ЕКГ", "всичко")], [])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("Режим", str(ctx.exception))

    def test_multiple_keys_and_manual(self):
        p = make_xlsx(
            [("А", "а1"), ("Б", "б1")],
            [("КП 1", "", "А или Б", "А | Б", 1, "условно", "бел."),
             ("КП 1", "", "Ръчно", None, 1, "задължително", "")],
        )
        reqs = build.load_config(p)["pathways"][0]["requirements"]
        self.assertEqual(reqs[0]["keys"], ["А", "Б"])
        self.assertEqual(reqs[0]["type"], "условно")
        self.assertEqual(reqs[1]["keys"], [])

    def test_unknown_key_reports_row(self):
        p = make_xlsx([("ЕКГ", "ЕКГ")], [("КП 1", "", "X", "ЕКГ | Непознат", 1, "задължително", "")])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("ред 2", str(ctx.exception))
        self.assertIn("Непознат", str(ctx.exception))

    def test_bad_type_and_count(self):
        p = make_xlsx([("ЕКГ", "ЕКГ")], [("КП 1", "", "X", "ЕКГ", "две", "може би", "")])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        msg = str(ctx.exception)
        self.assertIn("Брой", msg)
        self.assertIn("Тип", msg)

    def test_empty_kp_with_requirement_raises_with_row_number(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "ЕКГ", "ЕКГ", 1, "задължително", ""),
             (None, None, "Рентген", "", 1, "задължително", "")],
        )
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        msg = str(ctx.exception)
        self.assertIn("ред 3", msg)
        self.assertIn("КП", msg)

    def test_empty_kp_with_only_keys_raises(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "ЕКГ", "ЕКГ", 1, "задължително", ""),
             (None, None, "", "ЕКГ", 1, "задължително", "")],
        )
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("ред 3", str(ctx.exception))

    def test_truly_empty_row_is_skipped(self):
        p = make_xlsx(
            [("ЕКГ", "ЕКГ")],
            [("КП 1", "", "ЕКГ", "ЕКГ", 1, "задължително", ""),
             (None, None, None, None, None, None, None)],
        )
        cfg = build.load_config(p)
        self.assertEqual(len(cfg["pathways"]), 1)
        self.assertEqual(len(cfg["pathways"][0]["requirements"]), 1)

    def test_fractional_count_raises(self):
        p = make_xlsx([("ЕКГ", "ЕКГ")], [("КП 1", "", "X", "ЕКГ", 2.5, "задължително", "")])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("Брой", str(ctx.exception))


class LiteBuildTest(unittest.TestCase):
    def test_lite_has_no_genz_or_images(self):
        data_js = build.render_data_js({"dictionary": {}, "pathways": []}, "2026-01-01 00:00", "9.9")
        full = build.build_html(data_js)
        lite = build.build_html(data_js, lite=True)
        self.assertIn('id="genz-toggle"', full)
        self.assertNotIn('id="genz-toggle"', lite)
        self.assertNotIn('id="genz-overlay"', lite)
        # без мийм картинките (JPEG/PNG/WebP); SVG шарките на фона са позволени
        self.assertNotIn("data:image/jpeg", lite)
        self.assertNotIn("data:image/png", lite)
        self.assertNotIn("data:image/webp", lite)
        self.assertNotIn("data:image/svg", lite)
        self.assertNotIn('id="bg-motion"', lite)
        self.assertNotIn('MOTION_KEY', lite)
        self.assertIn('MOTION_KEY', full)
        self.assertIn('<div class="bg-menu" hidden>', lite)
        self.assertIn("window.KP_MEMES = {ok: [], missing: []}", lite)


class MemesTest(unittest.TestCase):
    def setUp(self):
        self.src = sorted((ROOT / "assets" / "memes" / "ok").glob("*.jpg"))[:2]
        self.dir = Path(tempfile.mkdtemp())
        (self.dir / "ok").mkdir()
        shutil.copy(self.src[0], self.dir / "ok" / "b.jpg")
        shutil.copy(self.src[1], self.dir / "ok" / "a.jpg")
        (self.dir / "ok" / "бележка.txt").write_text("не е картинка", encoding="utf-8")

    def test_without_cwebp_keeps_originals_in_name_order(self):
        uris = build_memes.load_category("ok", None, self.dir)
        self.assertEqual(uris, ["data:image/jpeg;base64," + base64.b64encode(p.read_bytes()).decode("ascii") for p in (self.src[1], self.src[0])])
        self.assertEqual(build_memes.load_category("missing", None, self.dir), [])

    @unittest.skipUnless(shutil.which("cwebp"), "няма cwebp")
    def test_with_cwebp_is_smaller_webp_in_name_order(self):
        uris = build_memes.load_category("ok", shutil.which("cwebp"), self.dir)
        self.assertEqual(len(uris), 2)
        for uri, original in zip(uris, (self.src[1], self.src[0])):
            self.assertTrue(uri.startswith("data:image/webp;base64,"))
            data = base64.b64decode(uri.split(",", 1)[1])
            self.assertEqual(data[:4] + data[8:12], b"RIFFWEBP")
            self.assertLess(len(data), original.stat().st_size)


class LegacyToolsTest(unittest.TestCase):
    """Историческите скриптове не пипат Настройки.xlsx без изричния флаг --overwrite-settings."""

    NAMES = ("seed_config.py", "seed_imaging.py", "apply_kp_decisions.py")

    def test_refuse_without_flag_and_leave_settings_untouched(self):
        xlsx = ROOT / "Настройки.xlsx"
        before = hashlib.sha256(xlsx.read_bytes()).hexdigest()
        for name, extra in zip(self.NAMES, (["/няма/такъв.xlsx"], ["--pathways"], [])):
            r = subprocess.run([sys.executable, str(ROOT / "tools" / "legacy" / name), *extra], capture_output=True, text=True, cwd=ROOT)
            self.assertNotEqual(r.returncode, 0, name)
            self.assertIn("--overwrite-settings", r.stderr, name)
        # и само импортирането (без пускане) не прави нищо
        r = subprocess.run([sys.executable, "-c", "import sys; sys.path.insert(0, 'tools/legacy'); import apply_kp_decisions"],
                           capture_output=True, text=True, cwd=ROOT)
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(hashlib.sha256(xlsx.read_bytes()).hexdigest(), before)

    def test_root_is_project_folder(self):
        for name in self.NAMES:
            src = (ROOT / "tools" / "legacy" / name).read_text(encoding="utf-8")
            self.assertIn("ROOT = Path(__file__).resolve().parent.parent.parent", src, name)


class RenderTest(unittest.TestCase):
    def test_data_js_escapes_script_close(self):
        js = build.render_data_js({"dictionary": {"x": {"mode": "any", "terms": ["</script>"]}}, "pathways": []}, "2026-09-27 10:00", "1.23")
        self.assertIn("\nwindow.KP_DATA = ", js)
        self.assertNotIn("</script>", js)
        self.assertIn("2026-09-27 10:00", js)
        self.assertIn("1.23", js)


class AppPartsTest(unittest.TestCase):
    def test_parts_are_joined_in_name_order_inside_one_strict_function(self):
        js = build.app_js()
        parts = sorted((ROOT / "src" / "app").glob("*.js"))
        self.assertGreater(len(parts), 1)
        self.assertTrue(js.startswith("(function () {\n  'use strict';\n"))
        self.assertTrue(js.endswith("})();\n"))
        pos = [js.index(p.read_text(encoding="utf-8")) for p in parts]
        self.assertEqual(pos, sorted(pos))
        self.assertIn(js, build.build_html("window.KP_DATA = {};\n"))


class SettingsStampTest(unittest.TestCase):
    """„Настройки от …“ се сменя само при истинска промяна – иначе src/data.js остава същият."""

    CFG = {"dictionary": {"ЕКГ": {"mode": "any", "terms": ["ЕКГ", "</script>"]}},
           "pathways": [{"id": "КП 1", "days": "", "requirements": []}]}

    def write(self, text):
        p = Path(tempfile.mkdtemp()) / "data.js"
        p.write_text(text, encoding="utf-8")
        return p

    def test_same_content_keeps_old_stamp_and_identical_file(self):
        old = build.render_data_js(self.CFG, "2026-01-02 03:04", "3.3")
        stamp = build.settings_stamp(self.CFG, "3.3", "2026-12-31 23:59", self.write(old))
        self.assertEqual(stamp, "2026-01-02 03:04")
        self.assertEqual(build.render_data_js(self.CFG, stamp, "3.3"), old)

    def test_changed_settings_or_version_get_new_stamp(self):
        p = self.write(build.render_data_js(self.CFG, "2026-01-02 03:04", "3.3"))
        self.assertEqual(build.settings_stamp(self.CFG, "3.4", "СЕГА", p), "СЕГА")
        changed = json.loads(json.dumps(self.CFG))
        changed["pathways"][0]["days"] = "3 дни"
        self.assertEqual(build.settings_stamp(changed, "3.3", "СЕГА", p), "СЕГА")

    def test_missing_or_broken_file_gets_new_stamp(self):
        self.assertEqual(build.settings_stamp(self.CFG, "3.3", "СЕГА", Path(tempfile.mkdtemp()) / "няма.js"), "СЕГА")
        self.assertEqual(build.settings_stamp(self.CFG, "3.3", "СЕГА", self.write("window.KP_DATA = {счупено;")), "СЕГА")
        self.assertEqual(build.settings_stamp(self.CFG, "3.3", "СЕГА", self.write("нещо друго")), "СЕГА")



class DeployTest(unittest.TestCase):
    def test_upload_sends_every_file_in_binary_mode(self):
        import deploy_ftp
        from unittest import mock
        d = Path(tempfile.mkdtemp())
        (d / "index.html").write_text("a", encoding="utf-8")
        (d / "Proverka_KP.html").write_text("bb", encoding="utf-8")
        ftp = mock.MagicMock()
        deploy_ftp.upload(ftp, "/", sorted(d.glob("*")))
        cmds = [c.args[0] for c in ftp.storbinary.call_args_list]
        self.assertEqual(cmds, ["STOR Proverka_KP.html", "STOR index.html"])
        ftp.cwd.assert_not_called()
        deploy_ftp.upload(ftp, "/www", [d / "index.html"])
        ftp.cwd.assert_called_with("/www")


class PdfLinksTest(unittest.TestCase):
    def test_every_pathway_has_an_official_pdf_under_the_host_limit(self):
        import re
        data = (ROOT / "src" / "data.js").read_text(encoding="utf-8")
        ids = re.findall(r'^   "id": "КП ([\d.]+)', data, flags=re.M)
        self.assertGreater(len(ids), 15)
        for num in ids:
            f = ROOT / "docs" / "pdf" / f"kp-{num}.pdf"
            self.assertTrue(f.exists(), f"липсва {f.name}")
            self.assertLess(f.stat().st_size, 2 * 1024 * 1024, f"{f.name} е над 2 MB")
            self.assertEqual(f.read_bytes()[:5], b"%PDF-")

    def test_upload_pdfs_goes_to_pdf_subfolder(self):
        from unittest import mock
        d = Path(tempfile.mkdtemp())
        (d / "kp-29.pdf").write_bytes(b"%PDF-1")
        ftp = mock.MagicMock()
        deploy_ftp.upload_pdfs(ftp, "/", [d / "kp-29.pdf"])
        ftp.mkd.assert_called_with("pdf")
        ftp.cwd.assert_called_with("pdf")
        self.assertEqual([c.args[0] for c in ftp.storbinary.call_args_list], ["STOR kp-29.pdf"])


class SiteDownloadTest(unittest.TestCase):
    def test_site_has_both_variants_and_download_dialog(self):
        site = ROOT / "dist" / "site"
        for name in ("index.html", "Proverka_KP.html", "Proverka_KP_bez_GenZ.html"):
            self.assertTrue((site / name).exists(), name)
        self.assertIn("Proverka_KP_bez_GenZ.html", (site / "index.html").read_text(encoding="utf-8"))
        self.assertLess((site / "Proverka_KP_bez_GenZ.html").stat().st_size, 2 * 1024 * 1024)


class SignalTest(unittest.TestCase):
    CFG = {"url": "https://signal.example.test/signal", "key": "test-key_1"}

    def test_without_config_no_network_at_all(self):
        html = build.build_html("window.KP_DATA = {};\n")
        self.assertNotIn("connect-src", html)
        self.assertIn("window.KP_SIGNAL = null;", html)
        self.assertNotIn("location.replace", html)
        self.assertIn("default-src 'none'", html)

    def test_with_config_only_that_address_is_allowed_in_both_variants(self):
        for lite in (False, True):
            html = build.build_html("window.KP_DATA = {};\n", lite=lite, signal=self.CFG)
            self.assertIn("img-src data:; connect-src https://signal.example.test/signal\">", html)
            self.assertEqual(html.count("connect-src"), 1)
            self.assertIn('"key": "test-key_1"', html)
            self.assertIn('id="signal-btn"', html)

    def test_config_must_be_https_and_well_formed(self):
        f = Path(tempfile.mkdtemp()) / "s.json"
        self.assertIsNone(build.load_signal(f))
        f.write_text(json.dumps(self.CFG), encoding="utf-8")
        self.assertEqual(build.load_signal(f), self.CFG)
        for bad in ('{"url": "http://a.test/x", "key": "k"}', '{"url": "https://a.test/x"}', "[]", "{", '{"url": "https://a.test/x; *", "key": "k"}'):
            f.write_text(bad, encoding="utf-8")
            with self.assertRaises(build.ConfigError):
                build.load_signal(f)

    def test_key_is_not_in_the_public_repo(self):
        cfg = build.load_signal()
        if not cfg:
            self.skipTest("няма локален signal.json")
        tracked = subprocess.run(["git", "grep", "-lF", "-e", cfg["key"]], cwd=ROOT, capture_output=True, text=True).stdout
        self.assertEqual(tracked, "")


if __name__ == "__main__":
    unittest.main()
