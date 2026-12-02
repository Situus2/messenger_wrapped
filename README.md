# Messenger Wrapped

Podsumowanie roku z rozmów na Messengerze w stylu Spotify Wrapped. Domyślnie liczy statystyki ogólne
ze wszystkich rozmów naraz (ile wiadomości, z kim najwięcej, Twoje emoji, godzina, typ rozmówcy),
a dodatkowo można zrobić karty dla jednej rozmowy lub grupy. Działa w 100% w przeglądarce:
plik z wiadomościami jest czytany lokalnie (Web Worker), nie jest nigdzie wysyłany ani zapisywany.
Po wczytaniu strony można włączyć tryb samolotowy i wszystko dalej działa.

## Struktura

| Plik | Rola |
| --- | --- |
| `index.html` | aplikacja: start z 3 krokami, podsumowanie ogólne, opcjonalny wybór jednej rozmowy, karty |
| `assets/js/count.js` | licznik wejść: jedno zapytanie `p=home` na `log.situus.pl/wrapped/hit`, bez ciasteczek i danych o urządzeniu |
| `assets/js/engine.js` | silnik (Web Worker): czytnik ZIP/ZIP64 bez bibliotek, parser eksportu Facebooka i eksportu szyfrowanych czatów, statystyki ogólne (`generateOverall`, rozmowy czytane po jednej) i jednej rozmowy (`generate`) |
| `assets/js/app.js` | strona główna, tryb samolotowy, wgrywanie, „Twój rok”, wybór rozmowy, nawigacja „wstecz” |
| `assets/js/stories.js` + `assets/css/stories.css` | karty podsumowania (dwa zestawy: ogólny `S.kind === 'overall'` i jednej rozmowy), odtwarzacz i arkusz udostępniania (używane też w wyeksportowanym pliku HTML) |
| `assets/js/exporter.js` | eksport kart: PNG 1080×1920 na relację (Instagram), ZIP wszystkich kart, samodzielny plik HTML |
| `assets/js/demo.js` | fikcyjne dane do przykładowych kart na stronie głównej (`WRAPPED_DEMO_OVERALL` i `WRAPPED_DEMO`) |
| `assets/fonts/`, `assets/css/fonts.css` | fonty Anybody i Figtree hostowane lokalnie (OFL), bez zapytań do Google |
| `sw.js` | service worker, dzięki któremu strona działa po odświeżeniu offline |
| `app.html`, `wybor_osob.html`, `design_new.html` | przekierowania ze starych adresów |

## Obsługiwane pliki

- ZIP lub JSON z „Pobierz dane z bezpiecznej pamięci” (czaty szyfrowane end-to-end),
- ZIP lub JSON z „Pobierz swoje informacje” na Facebooku (format **JSON**, nie HTML),
- kilka plików naraz: ta sama rozmowa z różnych eksportów jest łączona, a powtórzone wiadomości liczone raz.

## Uruchomienie lokalnie

Web Worker i service worker nie działają z `file://`, potrzebny jest serwer:

```bash
python -m http.server 8000
```

i wejdź na `http://localhost:8000`.

Po zmianie plików w `assets/` podbij `?v=` w `index.html`, `VERSION` w `app.js` i `exporter.js` oraz listę i nazwę cache w `sw.js`,
żeby użytkownicy dostali nową wersję.

## Licznik wejść

`assets/js/count.js` przy wejściu wysyła jedno zapytanie z samą nazwą strony. Odświeżenie w tej samej karcie
nie liczy się drugi raz, a podgląd z `localhost` nic nie wysyła. Serwer, który to zlicza, nie jest częścią
strony (działa na komputerze za `log.situus.pl`). Żeby wyłączyć licznik, ustaw w `count.js` `COUNT_URL = ''`.
