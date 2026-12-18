/* ==========================================================================
   Aether Studio — скрипты сайта
   --------------------------------------------------------------------------
   Четыре задачи: мобильное меню, появление блоков при прокрутке, форма
   заявки (собирает текст и открывает Telegram или почту) и год в подвале.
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

  /* ------------------------------------------------------------------ год -- */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
