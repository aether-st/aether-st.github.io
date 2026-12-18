#!/usr/bin/env python3
"""Собрать _data/downloads.yml из релизов GitHub.

Зачем так, а не запросом из браузера посетителя: сайт принципиально не обращается
к сторонним сервисам — иначе IP каждого посетителя уходил бы на GitHub. Поэтому
список версий собирается заранее (этот скрипт запускает GitHub Action) и лежит
рядом с сайтом как обычные данные.

Запуск локально:
    GITHUB_TOKEN=$(gh auth token) python scripts/update_downloads.py

В GitHub Actions токен даётся автоматически (secrets.GITHUB_TOKEN).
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

#: Сколько версий показывать в окне (свежие сверху).
VERSIONS_PER_PRODUCT = 4

#: Что отслеживаем. ``key`` — имя продукта, по которому его найдёт страница.
PRODUCTS = [
    {
        "key": "ASB",
        "repo": "aether-st/ASB",
        "title": "ASB — учёт для малого бизнеса",
        "hint": "Windows и Linux. Лицензия оформляется отдельно — цены в разделе «Услуги».",
    },
    {
        "key": "RU Translator",
        "repo": "aether-st/github-ru-translator",
        "title": "GitHub RU Translator",
        "hint": "Расширение для браузера: ставится распакованным или как архив расширения.",
    },
    {
        "key": "Fitz",
        "repo": "aether-st/Fitz-1.1.5.0",
        "title": "Fitz — ассистент на рабочем столе",
        "hint": "Открытый код: сборка собирается из исходников, готовых архивов пока нет.",
    },
    {
        "key": "Ghost Browser",
        "repo": "aether-st/Ghost-Browser",
        "title": "Ghost Browser",
        "hint": "Готовых сборок пока нет — только исходники. Статус pre-release.",
    },
]

#: Как определять платформу по имени файла.
PLATFORM_RULES = [
    (re.compile(r"\.exe$", re.I), "Windows", "Windows 10/11"),
    (re.compile(r"\.msi$", re.I), "Windows", "Windows (установщик)"),
    (re.compile(r"\.dmg$", re.I), "macOS", "macOS"),
    (re.compile(r"\.apk$", re.I), "Android", "Android"),
    (re.compile(r"chrome", re.I), "Chrome", "Chrome / Edge"),
    (re.compile(r"firefox", re.I), "Firefox", "Firefox"),
    (re.compile(r"\.aab$", re.I), "Android", "Android (AAB)"),
]

#: Файлы контрольных сумм — не платформа, а проверка целостности.
CHECKSUM_RE = re.compile(r"(sha256|checksums?)", re.I)


def api(path: str) -> object:
    url = f"https://api.github.com/{path}"
    request = urllib.request.Request(url)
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
    if size < 1024 * 1024:
        return f"{size / 1024:.0f} КБ"
    return f"{size / 1048576:.1f} МБ"


def platform_for(name: str) -> tuple[str, str]:
    for pattern, key, label in PLATFORM_RULES:
        if pattern.search(name):
            return key, label
    return "Linux", "Linux"


def yaml_string(value: str) -> str:
    """Безопасно записать строку в YAML."""
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def collect(product: dict) -> dict | None:
    repo = product["repo"]
    try:
        releases = api(f"repos/{repo}/releases?per_page=20")
    except urllib.error.HTTPError as error:
        print(f"  {repo}: ошибка {error.code} — пропускаю")
        return None
    if not isinstance(releases, list) or not releases:
        print(f"  {repo}: релизов нет")
        return None

    versions = []
    for release in releases:
        if release.get("draft") or release.get("prerelease"):
            continue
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
        if not files:
            continue
        versions.append(
            {
                "tag": release.get("tag_name", ""),
                "date": (release.get("published_at") or "")[:10],
                #: Первая (свежая) версия помечается в окне как «последняя».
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

    if not versions:
        print(f"  {repo}: релизы есть, но файлов для скачивания нет")
        return None

    print(f"  {repo}: версий {len(versions)}, файлов {sum(len(v['files']) for v in versions)}")
    return {"title": product["title"], "hint": product["hint"], "versions": versions}


def main() -> int:
    print("Собираю список сборок из релизов GitHub:")
    collected = {}
    for product in PRODUCTS:
        data = collect(product)
        if data:
            collected[product["key"]] = data

    if not collected:
        print("Нечего записывать: релизов с файлами нет.")
        TARGET.write_text("# Сборок пока нет: релизы без файлов.\n", encoding="utf-8")
        return 0

    lines = [
        "# Список сборок для окна «Скачать».",
        "#",
        "# Файл собирается автоматически: scripts/update_downloads.py",
        "# (запускается GitHub Action по расписанию и вручную). Руками править можно,",
        "# но следующие обновления перезапишут файл.",
        f"# Обновлено: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} UTC",
        "",
    ]
    for key, data in collected.items():
        lines.append(f"{yaml_string(key)}:")
        lines.append(f"  title: {yaml_string(data['title'])}")
        lines.append(f"  hint: {yaml_string(data['hint'])}")
        lines.append("  versions:")
        for index, version in enumerate(data["versions"]):
            lines.append(f"    - tag: {yaml_string(version['tag'])}")
            lines.append(f"      date: {yaml_string(version['date'])}")
            lines.append(f"      latest: {'true' if index == 0 else 'false'}")
            if version["notes"]:
                lines.append(f"      notes: {yaml_string(version['notes'])}")
            lines.append("      files:")
            for item in version["files"]:
                lines.append(f"        - platform: {yaml_string(item['platform'])}")
                lines.append(f"          label: {yaml_string(item['label'])}")
                lines.append(f"          name: {yaml_string(item['name'])}")
                lines.append(f"          size: {yaml_string(item['size'])}")
                lines.append(f"          url: {yaml_string(item['url'])}")
            if version["checksums"]:
                lines.append("      checksums:")
                for item in version["checksums"]:
                    lines.append(f"        - name: {yaml_string(item['name'])}")
                    lines.append(f"          url: {yaml_string(item['url'])}")
        lines.append("")

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nЗаписано: {TARGET.relative_to(ROOT)} ({len(lines)} строк)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
