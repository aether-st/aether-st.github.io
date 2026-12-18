/* ==========================================================================
   Aether Studio — скрипты сайта
   --------------------------------------------------------------------------
   Шесть задач: мобильное меню, появление блоков при прокрутке, форма заявки
   (собирает текст и открывает Telegram или почту), окно «Скачать» с версиями
   и платформами, копирование адреса RSS и год в подвале.
   Если JavaScript отключён, страница полностью читается: меню доступно
   как обычные якорные ссылки, блоки видны (класс .reveal не добавлен).
   ========================================================================== */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------- меню -- */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('nav');

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Закрыть' : 'Меню';
    });

    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A') {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = 'Меню';
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = 'Меню';
        toggle.focus();
      }
    });
  }

  /* ------------------------------------------------- появление при скролле */
  var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));

  function show(element) {
    element.classList.add('in');
  }

  function showVisible() {
    items.forEach(function (element) {
      if (element.getBoundingClientRect().top < window.innerHeight * 0.96) show(element);
    });
  }

  if (reduceMotion || !('IntersectionObserver' in window)) {
    items.forEach(show);
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          show(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });

    items.forEach(function (element) { observer.observe(element); });

    /* Страховка: всё, что уже на экране (и переходы по якорям), показываем сразу,
       чтобы блоки не оставались прозрачными при быстрой прокрутке. */
    showVisible();
    setTimeout(showVisible, 300);
    window.addEventListener('load', showVisible);
    window.addEventListener('hashchange', function () { setTimeout(showVisible, 80); });
  }

  /* --------------------------------------------------------- форма заявки -- */
  /* Ничего не отправляем на сервер: собираем текст и открываем Telegram или
     почтовую программу. Адреса приходят из _config.yml через data-атрибуты
     формы, поэтому менять их нужно только в конфиге сайта. */
  var form = document.getElementById('lead-form');

  if (form) {
    var status = document.getElementById('lead-status');
    var telegramBase = form.getAttribute('data-telegram') || '';
    var mailBase = form.getAttribute('data-email') || '';
    var required = ['lead-name', 'lead-message', 'lead-contact'];
    var labels = {
      'lead-name': 'имя',
      'lead-message': 'описание задачи',
      'lead-contact': 'контакт для ответа'
    };

    function valueOf(id) {
      var field = document.getElementById(id);
      return field ? field.value.replace(/^\s+|\s+$/g, '') : '';
    }

    function say(text, kind) {
      if (!status) return;
      status.textContent = text;
      status.className = 'lead-note' + (kind ? ' ' + kind : '');
    }

    function buildText() {
      return 'Здравствуйте! Меня зовут ' + valueOf('lead-name') + '.\n' +
        'Тема: ' + valueOf('lead-topic') + '\n' +
        'Задача: ' + valueOf('lead-message') + '\n' +
        'Связь: ' + valueOf('lead-contact');
    }

    function ready() {
      var missing = [];
      required.forEach(function (id) {
        var field = document.getElementById(id);
        var empty = !valueOf(id);
        if (field) field.classList.toggle('field-error', empty);
        if (empty) missing.push(id);
      });
      if (missing.length) {
        say('Не хватает: ' + missing.map(function (id) { return labels[id]; }).join(', ') +
          '. Заполните и нажмите кнопку снова.', 'warn');
        var first = document.getElementById(missing[0]);
        if (first) first.focus();
        return false;
      }
      return true;
    }

    /* Если ни один способ не сработал — показываем текст, чтобы выделить вручную.
       Молчаливая кнопка хуже всего: пользователь думает, что она сломана. */
    function showManual(text) {
      if (!status) return;
      say('Скопировать автоматически не получилось. Выделите текст ниже и нажмите Ctrl+C.', 'warn');
      var area = document.createElement('textarea');
      area.value = text;
      area.rows = 5;
      area.className = 'lead-manual';
      status.parentNode.insertBefore(area, status.nextSibling);
      area.focus();
      area.select();
    }

    function copyText(text) {
      /* Сначала синхронный способ: он отвечает сразу и не требует разрешений.
         Асинхронный Clipboard API в части браузеров просто не отвечает —
         кнопка при этом выглядела бы «мёртвой». */
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.top = '0';
      area.style.left = '0';
      area.style.opacity = '0';
      area.style.pointerEvents = 'none';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, text.length);
      var copied = false;
      try {
        copied = document.execCommand('copy');
      } catch (error) {
        copied = false;
      }
      document.body.removeChild(area);

      if (copied) {
        say('Текст скопирован — вставьте его в чат или письмо.', 'ok');
        return;
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        /* Явный флаг, а не разбор класса сообщения: класс мог остаться «ok»
           от предыдущего действия, и страховка молчала бы. */
        var pending = true;
        navigator.clipboard.writeText(text).then(function () {
          pending = false;
          say('Текст скопирован — вставьте его в чат или письмо.', 'ok');
        }, function () {
          pending = false;
          showManual(text);
        });
        setTimeout(function () {
          if (pending) showManual(text);
        }, 1000);
        return;
      }

      showManual(text);
    }

    /* Кнопку ищем вручную, поднимаясь по родителям: closest() есть не везде,
       а сайт должен работать и в старых браузерах. */
    function buttonFrom(node) {
      while (node && node !== form) {
        if (node.tagName === 'BUTTON' && node.getAttribute('data-lead')) return node;
        node = node.parentNode;
      }
      return null;
    }

    form.addEventListener('click', function (event) {
      var button = buttonFrom(event.target);
      if (!button) return;

      var action = button.getAttribute('data-lead');

      if (action === 'copy') {
        copyText(buildText());
        return;
      }
      if (!ready()) return;

      var encoded = encodeURIComponent(buildText());

      if (action === 'telegram') {
        var url = telegramBase + '?text=' + encoded;
        var opened = window.open(url, '_blank', 'noopener');
        /* Браузер мог заблокировать новую вкладку: тогда идём в ней же,
           чтобы кнопка не выглядела «мёртвой». */
        if (!opened) window.location.href = url;
        say('Открываем Telegram. Если чат не появился — нажмите «Скопировать текст» ' +
            'и вставьте его вручную.', 'ok');
      } else {
        window.location.href = 'mailto:' + mailBase +
          '?subject=' + encodeURIComponent('Заявка с сайта Aether') +
          '&body=' + encoded;
        /* Почтовой программы на компьютере может не быть — тогда mailto
           визуально «ничего не делает». Поэтому сразу даём адрес и запасной путь. */
        say('Открываем почтовую программу с готовым письмом. Если ничего не произошло, ' +
            'напишите на ' + mailBase + ' — текст уже готов, нажмите «Скопировать текст».', 'ok');
      }
    });
  }

  /* ------------------------------------------- копирование (адрес RSS) -- */
  /* Кнопки с data-copy копируют текст и отвечают на нажатие: если ничего
     не сообщить, пользователь считает кнопку сломанной. */
  (function () {
    function find(node) {
      while (node && node !== document) {
        if (node.getAttribute && node.getAttribute('data-copy') !== null) return node;
        node = node.parentNode;
      }
      return null;
    }

    function put(text) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.top = '0';
      area.style.left = '0';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (error) {
        ok = false;
      }
      document.body.removeChild(area);
      if (ok) return true;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
      return false;
    }

    document.addEventListener('click', function (event) {
      var button = find(event.target);
      if (!button) return;
      event.preventDefault();
      var done = put(button.getAttribute('data-copy'));
      var original = button.getAttribute('data-label') || button.textContent;
      button.setAttribute('data-label', original);
      button.textContent = done ? 'Адрес скопирован' : 'Скопируйте вручную';
      setTimeout(function () { button.textContent = original; }, 2200);
    });
  })();

  /* ------------------------------------------------------ окно «Скачать» -- */
  /* Версии и платформы показываем в окне, а ссылки ведут прямо на файл:
     страница GitHub при скачивании не открывается. Данные — из _data/downloads.yml
     (обычный JSON рядом со страницей, никаких запросов к GitHub из браузера). */
  var downloadsNode = document.getElementById('downloads-data');
  var modal = document.getElementById('download-modal');

  if (downloadsNode && modal) {
    var catalog = {};
    try {
      catalog = JSON.parse(downloadsNode.textContent) || {};
    } catch (error) {
      catalog = {};
    }

    var modalBody = document.getElementById('download-body');
    var triggerElement = null;

    function make(tag, className, text) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    }

    function climb(node, attr) {
      while (node && node !== document) {
        if (node.getAttribute && node.getAttribute(attr) !== null) return node;
        node = node.parentNode;
      }
      return null;
    }

    function prettyDate(value) {
      if (!value || value.length < 10) return '';
      return value.slice(8, 10) + '.' + value.slice(5, 7) + '.' + value.slice(0, 4);
    }

    function buildProduct(key) {
      var product = catalog[key];
      if (!product) return null;

      var fragment = document.createDocumentFragment();
      fragment.appendChild(make('h2', 'modal-title', product.title));
      fragment.appendChild(make('p', 'modal-hint', product.hint || ''));

      /* Скриншоты: видно, что именно скачиваешь. Картинки лежат у нас,
         никаких обращений к сторонним сервисам. */
      if (product.screens && product.screens.length) {
        fragment.appendChild(make('h3', 'modal-sub', 'Как это выглядит'));
        var gallery = make('div', 'modal-screens');
        product.screens.forEach(function (screen) {
          var shot = make('a', 'screen');
          shot.setAttribute('href', screen.thumb);
          shot.setAttribute('target', '_blank');
          shot.setAttribute('rel', 'noopener');
          var image = make('img');
          image.setAttribute('src', screen.thumb);
          image.setAttribute('alt', screen.title || '');
          image.setAttribute('loading', 'lazy');
          shot.appendChild(image);
          if (screen.title) shot.appendChild(make('span', null, screen.title));
          gallery.appendChild(shot);
        });
        fragment.appendChild(gallery);
      }

      /* Проект живёт не на GitHub (например, игра на itch.io): показываем честную
         внешнюю ссылку, а не кнопку, которая ничего не скачивает. */
      if (product.external && product.external.length) {
        fragment.appendChild(make('h3', 'modal-sub', 'Где взять'));
        product.external.forEach(function (item) {
          var row = make('div', 'file-row');
          var info = make('div', 'file-info');
          info.appendChild(make('b', null, item.label));
          info.appendChild(make('span', 'file-name', item.name));
          row.appendChild(info);
          var go = make('a', 'btn btn-primary', 'Открыть');
          go.setAttribute('href', item.url);
          go.setAttribute('target', '_blank');
          go.setAttribute('rel', 'noopener');
          row.appendChild(go);
          fragment.appendChild(row);
          if (item.note) fragment.appendChild(make('p', 'release-foot', item.note));
        });
      }

      if (product.versions && product.versions.length) {
        fragment.appendChild(make('h3', 'modal-sub', 'Скачать'));
      }
      var list = make('div', 'release-list');
      (product.versions || []).forEach(function (version, index) {
        var item = make('details', 'release');
        if (index === 0) item.setAttribute('open', 'open');

        var summary = make('summary', 'release-head');
        summary.appendChild(make('b', null, version.current ? 'текущее состояние' : (version.tag || 'версия')));
        if (version.date) summary.appendChild(make('span', 'release-date', prettyDate(version.date)));
        if (version.latest) summary.appendChild(make('span', 'badge badge-hot', 'последняя'));
        item.appendChild(summary);

        (version.files || []).forEach(function (file) {
          var row = make('div', 'file-row');
          var info = make('div', 'file-info');
          info.appendChild(make('b', null, file.label || file.platform));
          info.appendChild(make('span', 'file-name', file.name + (file.size ? ' · ' + file.size : '')));
          row.appendChild(info);

          var link = make('a', 'btn btn-primary btn-small', 'Скачать');
          link.setAttribute('href', file.url);
          link.setAttribute('download', '');
          link.setAttribute('rel', 'noopener');
          row.appendChild(link);
          item.appendChild(row);
        });

        var foot = make('p', 'release-foot');
        var footLinks = [];
        (version.checksums || []).forEach(function (sum) {
          var check = make('a', null, sum.name);
          check.setAttribute('href', sum.url);
          check.setAttribute('rel', 'noopener');
          footLinks.push(check);
        });
        if (version.notes) {
          var notes = make('a', null, 'что нового в этой версии');
          notes.setAttribute('href', version.notes);
          notes.setAttribute('rel', 'noopener');
          footLinks.push(notes);
        }
        footLinks.forEach(function (link, index) {
          if (index) foot.appendChild(make('span', null, ' · '));
          foot.appendChild(link);
        });
        if (foot.childNodes.length) item.appendChild(foot);

        list.appendChild(item);
      });
      fragment.appendChild(list);

      fragment.appendChild(make('p', 'modal-note',
        'Файлы скачиваются напрямую: страница GitHub не открывается. ' +
        'Где есть контрольная сумма — она рядом с кнопкой. Архив исходников ' +
        'пригодится, если готовой сборки для вашей системы нет.'));
      return fragment;
    }

    function openModal(key, trigger) {
      var content = buildProduct(key);
      if (!content) return;
      triggerElement = trigger || null;
      modalBody.textContent = '';
      modalBody.appendChild(content);
      modal.hidden = false;
      document.documentElement.classList.add('modal-open');
      var closeButton = modal.querySelector('.modal-close');
      if (closeButton) closeButton.focus();
    }

    function closeModal() {
      modal.hidden = true;
      document.documentElement.classList.remove('modal-open');
      if (triggerElement && triggerElement.focus) triggerElement.focus();
    }

    document.addEventListener('click', function (event) {
      var opener = climb(event.target, 'data-download');
      if (opener) {
        event.preventDefault();
        openModal(opener.getAttribute('data-download'), opener);
        return;
      }
      if (climb(event.target, 'data-modal-close')) closeModal();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden) closeModal();
    });
  }

  /* ------------------------------------------------------------------ год -- */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
