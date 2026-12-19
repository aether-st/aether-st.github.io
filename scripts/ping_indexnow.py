#!/usr/bin/env python3
"""Сообщить Яндексу и Bing об адресах сайта через IndexNow.

Зачем: новый сайт без входящих ссылок краулеры находят месяцами. IndexNow —
протокол, по которому сайт сам говорит поисковикам «вот эти адреса обновились».
Google в нём не участвует (у него Search Console), а Яндекс и Bing участвуют.

Ключ лежит в корне сайта файлом ``indexnow-key.txt``: поисковик скачивает его
и проверяет, что заявку отправил владелец домена.

Запуск:
    python scripts/ping_indexnow.py            # отправить все адреса из карты сайта
    python scripts/ping_indexnow.py --dry-run  # только показать, что отправим
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = "https://aetherst.ru"
KEY_FILE = Path(__file__).resolve().parent.parent / "indexnow-key.txt"
ENDPOINT = "https://api.indexnow.org/indexnow"
#: IndexNow принимает до 10 000 адресов за раз, нам хватит с запасом.
MAX_URLS = 200


def fetch(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "aether-indexnow"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", "replace")


def sitemap_urls() -> list[str]:
    xml = fetch(f"{SITE}/sitemap.xml")
    urls = re.findall(r"<loc>([^<]+)</loc>", xml)
    return [url.strip() for url in urls if url.strip().startswith(SITE)][:MAX_URLS]


def main() -> int:
    if not KEY_FILE.exists():
        print(f"нет файла с ключом: {KEY_FILE}")
        return 1
    key = KEY_FILE.read_text(encoding="utf-8").strip()

    urls = sitemap_urls()
    if not urls:
        print("в карте сайта нет адресов — нечего отправлять")
        return 1

    host = urls[0].split("/")[2]
    payload = {
        "host": host,
        "key": key,
        "keyLocation": f"{SITE}/indexnow-key.txt",
        "urlList": urls,
    }
    print(f"отправляю адресов: {len(urls)} (хост {host})")
    for url in urls[:5]:
        print(f"  {url}")
    if len(urls) > 5:
        print(f"  … и ещё {len(urls) - 5}")

    if "--dry-run" in sys.argv:
        print("проверочный запуск: ничего не отправлено")
        return 0

    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        ENDPOINT,
        data=body,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "aether-indexnow",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            print(f"ответ поисковика: HTTP {response.status} {response.reason}")
            return 0 if response.status in (200, 202) else 1
    except urllib.error.HTTPError as error:
        # 403 — ключ не найден или не совпадает, 422 — адреса не с этого хоста
        print(f"ответ поисковика: HTTP {error.code} {error.reason}")
        print(error.read().decode("utf-8", "replace")[:300])
        return 1
    except Exception as error:  # noqa: BLE001
        print(f"не отправилось: {type(error).__name__}: {error}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
