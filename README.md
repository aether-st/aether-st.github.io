# aetherst.ru — сайт студии

Репозиторий `aether-st.github.io` (GitHub Pages) обслуживает домен **aetherst.ru**:
DNS на Cloudflare, A-записи ведут на адреса GitHub Pages, `CNAME` в корне задаёт домен.

Многостраничный сайт Aether Studio: продукты, услуги и цены, о студии, вопросы, контакты.
Живой адрес: **https://aetherst.ru** (домен на Cloudflare, хостинг — GitHub Pages)

Собирается **Jekyll на GitHub Pages** — бесплатно, без сборки на своей машине:
GitHub пересобирает сайт при каждом коммите в `main`.

## Как устроено

| Что | Зачем |
|---|---|
| `_config.yml` | название, описание, контакты, `exclude` служебных файлов |
| `_data/nav.yml` | меню сайта: один список для шапки и подвала |
| `_data/products.yml` | продукты по трём разделам: коммерческий, открытый код, игры |
| `_data/services.yml` | услуги с ценами и тарифы лицензии |
| `_data/faq.yml` | вопросы и ответы |
| `_data/downloads.yml` | сборки, исходники и скриншоты для окна «Скачать»: собирается автоматически |
| `_layouts/default.html` | общий каркас страницы: голова, шапка, содержимое, подвал |
| `_layouts/post.html` | макет статьи: дата, время чтения, форма заявки, крошки |
| `_includes/head.html` | мета, canonical, Open Graph, JSON-LD организации |
| `_includes/header.html` | шапка с меню и подсветкой текущего раздела |
| `_includes/footer.html` | подвал: разделы, продукты, контакты |
| `_includes/lead-form.html` | форма заявки: собирает текст и открывает Telegram или почту |
| `_includes/download-modal.html` | окно «Скачать» и данные к нему |
| `index.html` | главная |
| `products/`, `services/`, `about/`, `faq/`, `contacts/`, `privacy/` | разделы сайта (`index.html` внутри папки = адрес со слэшем) |
| `indie/` | направление для разработчиков: лицензии, защита, приватность |
| `articles/index.html`, `_posts/*.md` | статьи: список и сами тексты |
| `feed.xml` | Atom-лента статей (написана на Liquid, без плагинов) |
| `404.html` | страница «не найдено» |
| `sitemap.xml` | карта сайта, генерируется из страниц |
| `robots.txt` | индексация |
| `styles.css`, `app.js`, `assets/` | оформление, скрипты, картинки: `.webp` + запасной `.jpg`/`.png` |
| `assets/screens/` | скриншоты продуктов из их репозиториев (сжаты в webp) |
| `scripts/update_downloads.py` | собирает `_data/downloads.yml` из релизов GitHub |
| `.github/workflows/` | Action: обновляет список сборок по расписанию и вручную |

## Как добавить страницу

1. Создайте папку с `index.html`, например `cases/index.html`, и начните файл с Front Matter:

   ```yaml
   ---
   layout: default
   title: Кейсы
   description: Что мы сделали для клиентов.
   ---
   ```

   Дальше — обычный HTML. Меню подхватится из `_data/nav.yml`, шапка и подвал — из шаблонов.

2. Если страницу нужно показать в меню — добавьте её в `_data/nav.yml`:

   ```yaml
   - title: Кейсы
     url: /cases/
   ```

3. Коммит в `main` — через минуту страница на сайте и в `sitemap.xml`.

## Как добавить статью

Статьи — обычные файлы в `_posts/`, имя обязательно `ГГГГ-ММ-ДД-короткое-имя.md`
(из короткого имени получается адрес: `/articles/короткое-имя/`).

```yaml
---
title: "Заголовок до 70 символов"
description: >-
  Одно-два предложения для поиска и для списка статей.
date: 2026-12-20
tags: [разработка]
---

Текст статьи обычным Markdown. Код — в тройных обратных кавычках.
```

Дальше ничего делать не нужно: статья появится в `/articles/`, в ленте
`/feed.xml`, в `sitemap.xml`, а на странице `/indie/` — если у неё есть тег
`разработка`. Дата не должна быть в будущем: Jekyll не публикует такие записи.

## Как править продукты и цены

Всё содержимое живёт в `_data/*.yml`, разметка — в шаблонах. Цены на лицензию должны
совпадать с тем, что продаёт сама программа: `TARIFFS` в `asb/blueprints/licensing.py`
и `templates/activate.html` в репозитории ASB.

## Как посмотреть локально

GitHub собирает Jekyll сам, но если хотите видеть страницы у себя:

```bash
# вариант 1: с Jekyll (нужен Ruby)
gem install bundler jekyll && jekyll serve --port 4000

# вариант 2: без Jekyll видно только содержимое, Liquid-теги не раскроются
python3 -m http.server 8000
```

## Проверки перед публикацией

```bash
# front matter, баланс Liquid-тегов, ссылки на шаблоны
python3 - <<'PY'
import pathlib, re, yaml
bad = []
for f in sorted(pathlib.Path('.').rglob('*.html')):
    if '_layouts' in f.parts or '_includes' in f.parts or '.git' in f.parts:
        continue
    text = f.read_text(encoding='utf-8')
    yaml.safe_load(text.split('---')[1])
    if len(re.findall(r'{%\s*(if|for)\b', text)) != len(re.findall(r'{%\s*(endif|endfor)\b', text)):
        bad.append(str(f))
print('проблемы:', bad or 'нет')
PY

# вёрстка и стили — внешними валидаторами (например, для собранной страницы)
curl -s -H "Content-Type: text/html; charset=utf-8" \
  --data-binary @index.html "https://validator.w3.org/nu/?out=json" | grep -c '"type": "error"'
```

## Принципы, которые не меняем

* **никаких внешних CDN, шрифтов, аналитики и трекеров** — только системные шрифты и локальные файлы;
* **никаких счётчиков ради счётчиков**: на сайте нет цифр «сколько у нас тестов» — клиенту важно,
  что продукт умеет и сколько стоит;
* страница **читается без JavaScript**: меню работает как якорные ссылки, блоки видны;
* анимации отключаются при `prefers-reduced-motion`;
* тексты и цены должны совпадать с тем, что продукт продаёт на самом деле.
