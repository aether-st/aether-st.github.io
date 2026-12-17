/* ==========================================================================
   Aether Studio — скрипты сайта
   --------------------------------------------------------------------------
   Три задачи: мобильное меню, появление блоков при прокрутке, год в подвале.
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

  /* ------------------------------------------------------------------ год -- */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
