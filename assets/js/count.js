/*
 * Messenger Wrapped: licznik wejść.
 * Przy wejściu wysyła jedno zapytanie z nazwą strony ("home" albo "app") i niczym więcej:
 * bez ciasteczek, identyfikatora, danych o przeglądarce i czegokolwiek z wgranego pliku.
 * Odświeżenie w tej samej karcie nie liczy się drugi raz.
 * Aby wyłączyć licznik: COUNT_URL = ''.
 */
(function () {
  'use strict';

  const COUNT_URL = 'https://log.situus.pl/wrapped/hit';
  if (!COUNT_URL || /^(localhost|127\.|\[::1\]|$)/.test(location.hostname)) return;

  const page = /app\.html$/i.test(location.pathname) ? 'app' : 'home';
  try {
    if (sessionStorage.getItem(`mw-hit-${page}`)) return;
    sessionStorage.setItem(`mw-hit-${page}`, '1');
  } catch (err) { /* bez sessionStorage liczymy każde wejście */ }

  const body = `p=${page}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(COUNT_URL, new Blob([body], { type: 'text/plain' }))) return;
  } catch (err) { /* niżej zwykły fetch */ }
  fetch(COUNT_URL, { method: 'POST', body, mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(() => {});
})();
