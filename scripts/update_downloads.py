#!/usr/bin/env python3
"""Собрать _data/downloads.yml — данные для окна «Скачать».

Что попадает в файл:

* сборки из релизов GitHub (Windows/Linux, архивы расширений);
* архивы исходного кода: для проектов без готовых сборок это единственное,
  что можно предложить, — и это честнее, чем кнопка, которая никуда не ведёт;
* скриншоты продуктов (лежат в репозиториях, здесь — уже сжатые копии из assets);
* внешние ссылки для проектов, которые живут не на GitHub (PURGATORY на itch.io).

Зачем собирать заранее, а не запрашивать из браузера: сайт принципиально не
обращается к сторонним сервисам, иначе IP каждого посетителя уходил бы на GitHub,
а лимит API (60 запросов в час на адрес) быстро заканчивался бы.

Запуск локально:
    GITHUB_TOKEN=$(gh auth token) python scripts/update_downloads.py
В GitHub Actions токен даётся автоматически.
"""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "_data" / "downloads.yml"

#: Сколько версий показывать (свежие сверху).
VERSIONS_PER_PRODUCT = 4

#: Продукты. ``key`` совпадает с ``short`` в _data/products.yml — по нему
#: страница находит данные для кнопки «Скачать».
PRODUCTS = [
    {
        "key": "ASB",
        "repo": "aether-st/ASB",
        "title": "ASB — учёт для малого бизнеса",
        "hint": "Windows и Linux. Лицензия оформляется отдельно — цены в разделе «Услуги».",
        "screens": [
            ("/assets/screens/asb-3-dashboard.webp", "Сводка за день"),
            ("/assets/screens/asb-5-sale.webp", "Продажа в один клик"),
            ("/assets/screens/asb-4-products.webp", "Товары и остатки"),
            ("/assets/screens/asb-6-finance.webp", "Финансы"),
            ("/assets/screens/asb-2-login.webp", "Вход"),
            ("/assets/screens/asb-1-activate.webp", "Активация лицензии"),
        ],
    },
    {
        "key": "RU Translator",
        "repo": "aether-st/github-ru-translator",
        "title": "GitHub RU Translator",
        "hint": "Расширение для браузера: Chrome и Firefox.",
        "screens": [("/assets/screens/translator-demo.webp", "Перевод интерфейса GitHub")],
    },
    {
        "key": "Fitz",
        "repo": "aether-st/Fitz-1.1.5.0",
        "title": "Fitz — ассистент на рабочем столе",
        "hint": "Открытый код: готовых сборок нет, доступен архив исходников.",
        "screens": [
            ("/assets/fitz-settings.webp", "Настройки персонажа"),
            ("/assets/fitz-splash.webp", "Экран запуска"),
        ],
    },
    {
        "key": "Aether Sentinel",
        "repo": "aether-st/aether-sentinel-web",
        "title": "Aether Sentinel — сканер локальной сети",
        "hint": "Веб-приложение: ставится из исходников, запускается локально.",
        "screens": [
            ("/assets/screens/sentinel-1-dashboard.webp", "Панель устройств"),
            ("/assets/screens/sentinel-3-reports.webp", "Отчёты"),
            ("/assets/screens/sentinel-2-settings.webp", "Настройки"),
            ("/assets/screens/sentinel-4-splash.webp", "Экран запуска"),
        ],
    },
    {
        "key": "Ghost Browser",
        "repo": "aether-st/Ghost-Browser",
        "title": "Ghost Browser",
        "hint": "Статус pre-release: готовых сборок пока нет, есть исходники и Android-проект.",
        "screens": [
            ("/assets/screens/ghost-start.webp", "Стартовая страница"),
            ("/assets/screens/ghost-android.webp", "Android: трафик заблокирован без Tor"),
        ],
    },
]

#: Проекты, которые живут не на GitHub. Скачать файл напрямую нельзя,
#: поэтому показываем честную внешнюю ссылку и подпись.
EXTERNAL_PRODUCTS = [
    {
        "key": "PURGATORY",
        "title": "PURGATORY — рогалик",
        "hint": "Игра развивается: ранняя играбельная сборка лежит на itch.io.",
        "screens": [("/assets/purgatory.webp", "Ранняя сборка")],
        "external": [
            {
                "label": "itch.io",
                "name": "Открыть страницу игры",
                "url": "https://ishiraa.itch.io/purgatory",
                "note": "Файл отдаёт itch.io — у нас он не хранится.",
            }
        ],
    }
]

#: Платформа по имени файла.
PLATFORM_RULES = [
    (re.compile(r"\.exe$", re.I), "Windows", "Windows 10/11"),
    (re.compile(r"\.msi$", re.I), "Windows", "Windows (установщик)"),
    (re.compile(r"\.dmg$", re.I), "macOS", "macOS"),
    (re.compile(r"\.apk$", re.I), "Android", "Android"),
    (re.compile(r"chrome", re.I), "Chrome", "Chrome / Edge"),
    (re.compile(r"firefox", re.I), "Firefox", "Firefox"),
    (re.compile(r"\.aab$", re.I), "Android", "Android (AAB)"),
]

CHECKSUM_RE = re.compile(r"(sha256|checksums?)", re.I)


def api(path: str) -> object:
    request = urllib.request.Request(f"https://api.github.com/{path}")
    request.add_header("Accept", "application/vnd.github+json")
    request.add_header("User-Agent", "aether-site-downloads")
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def human_size(size: int) -> str:
    if size < 1024:
        return f"{size} Б"
    if size < 1048576:
        return f"{size / 1024:.0f} КБ"
    return f"{size / 1048576:.1f} МБ"


def platform_for(name: str) -> tuple[str, str]:
    for pattern, key, label in PLATFORM_RULES:
        if pattern.search(name):
            return key, label
    return "Linux", "Linux"


def source_archive(repo: str, ref: str, kind: str) -> dict:
    """Архив исходников: свой тег или ветка по умолчанию."""
    if kind == "tag":
        url = f"https://github.com/{repo}/archive/refs/tags/{ref}.zip"
        name = f"{repo.split('/')[-1]}-{ref}.zip"
    else:
        url = f"https://github.com/{repo}/archive/refs/heads/{ref}.zip"
        name = f"{repo.split('/')[-1]}-{ref}.zip"
    return {"platform": "Исходный код", "label": "Исходный код", "name": name, "size": "", "url": url}


def collect(product: dict) -> dict | None:
    repo = product["repo"]
    try:
        info = api(f"repos/{repo}")
        default_branch = info.get("default_branch", "main") if isinstance(info, dict) else "main"
        releases = api(f"repos/{repo}/releases?per_page=20")
    except urllib.error.HTTPError as error:
        print(f"  {repo}: ошибка {error.code}")
        return None

    versions: list[dict] = []
    for release in releases if isinstance(releases, list) else []:
        if release.get("draft") or release.get("prerelease"):
            continue
        tag = release.get("tag_name", "")
        assets = release.get("assets") or []
        files, checksums = [], []
        for asset in assets:
            name = asset.get("name", "")
            if CHECKSUM_RE.search(name):
                checksums.append(asset)
                continue
            key, label = platform_for(name)
            files.append(
                {
                    "platform": key,
                    "label": label,
                    "name": name,
                    "size": human_size(asset.get("size", 0)),
                    "url": asset.get("browser_download_url", ""),
                }
            )
        # Исходники добавляем всегда: даже если сборок нет, скачать что-то можно.
        files.append(source_archive(repo, tag, "tag") if tag else source_archive(repo, default_branch, "branch"))
        if not files:
            continue
        versions.append(
            {
                "tag": tag or default_branch,
                "date": (release.get("published_at") or "")[:10],
                "latest": not versions,
                "notes": release.get("html_url", ""),
                "files": files,
                "checksums": [
                    {"name": a.get("name", ""), "url": a.get("browser_download_url", "")}
                    for a in checksums
                ],
            }
        )
        if len(versions) >= VERSIONS_PER_PRODUCT:
            break

    # Релизов нет вообще (например, проект только в разработке) — предлагаем исходники.
    if not versions:
        files = [source_archive(repo, default_branch, "branch")]
        versions = [
            {
                "tag": default_branch,
                "date": "",
                "latest": True,
                "notes": f"https://github.com/{repo}",
                "files": files,
                "checksums": [],
                "current": True,
            }
        ]

    binary_files = [
        f for v in versions for f in v["files"] if f["label"] != "Исходный код"
    ]
    meta = versions[0]["tag"]
    if binary_files:
        meta += " · " + " · ".join(f"{f['label'].split()[0]} {f['size']}".strip() for f in binary_files[:2])
    else:
        meta = "исходный код · " + versions[0]["tag"]

    print(f"  {repo}: версий {len(versions)}, сборок {len(binary_files)}, исходники есть")
    return {
        "title": product["title"],
        "hint": product["hint"],
        "meta": meta,
        "screens": [{"thumb": path, "title": title} for path, title in product.get("screens", [])],
        "versions": versions,
    }


def yaml_string(value: str) -> str:
    escaped = str(value).replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def write_yaml(products: dict) -> None:
    lines = [
        "# Данные для окна «Скачать».",
        "#",
        "# Файл собирается автоматически: scripts/update_downloads.py",
        "# (запускается GitHub Action по расписанию и вручную).",
        "# Руками править можно, но следующее обновление перезапишет файл.",
        f"# Обновлено: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} UTC",
        "",
    ]
    for key, data in products.items():
        lines.append(f"{yaml_string(key)}:")
        lines.append(f"  title: {yaml_string(data['title'])}")
        lines.append(f"  hint: {yaml_string(data['hint'])}")
        if data.get("meta"):
            lines.append(f"  meta: {yaml_string(data['meta'])}")
        if data.get("screens"):
            lines.append("  screens:")
            for screen in data["screens"]:
                lines.append(f"    - thumb: {yaml_string(screen['thumb'])}")
                lines.append(f"      title: {yaml_string(screen['title'])}")
        if data.get("external"):
            lines.append("  external:")
            for item in data["external"]:
                lines.append(f"    - label: {yaml_string(item['label'])}")
                lines.append(f"      name: {yaml_string(item['name'])}")
                lines.append(f"      url: {yaml_string(item['url'])}")
                lines.append(f"      note: {yaml_string(item['note'])}")
        if data.get("versions"):
            lines.append("  versions:")
            for index, version in enumerate(data["versions"]):
                lines.append(f"    - tag: {yaml_string(version['tag'])}")
                lines.append(f"      date: {yaml_string(version.get('date', ''))}")
                lines.append(f"      latest: {'true' if version.get('latest') else 'false'}")
                if version.get("current"):
                    lines.append("      current: true")
                if version.get("notes"):
                    lines.append(f"      notes: {yaml_string(version['notes'])}")
                lines.append("      files:")
                for item in version["files"]:
                    lines.append(f"        - platform: {yaml_string(item.get('platform', 'Исходный код'))}")
                    lines.append(f"          label: {yaml_string(item['label'])}")
                    lines.append(f"          name: {yaml_string(item['name'])}")
                    lines.append(f"          size: {yaml_string(item.get('size', ''))}")
                    lines.append(f"          url: {yaml_string(item['url'])}")
                if version.get("checksums"):
                    lines.append("      checksums:")
                    for item in version["checksums"]:
                        lines.append(f"        - name: {yaml_string(item['name'])}")
                        lines.append(f"          url: {yaml_string(item['url'])}")
        lines.append("")

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nЗаписано: {TARGET.relative_to(ROOT)} ({len(lines)} строк)")


def main() -> int:
    print("Собираю данные для окна «Скачать»:")
    products: dict = {}
    for product in PRODUCTS:
        data = collect(product)
        if data:
            products[product["key"]] = data
    for external in EXTERNAL_PRODUCTS:
        products[external["key"]] = {
            "title": external["title"],
            "hint": external["hint"],
            "meta": external["external"][0]["label"],
            "screens": [
                {"thumb": path, "title": title} for path, title in external.get("screens", [])
            ],
            "external": external["external"],
        }
    write_yaml(products)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
