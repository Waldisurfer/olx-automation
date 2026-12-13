---
name: olx-listing
description: >-
  Wystawia przedmiot na OLX.pl ze zdjęć: rozpoznaje przedmiot, pisze tytuł i opis po polsku,
  wycenia na podstawie podobnych ogłoszeń, a po akceptacji wypełnia i publikuje ogłoszenie
  w przeglądarce (Claude in Chrome) na zalogowanym koncie użytkownika. Użyj, gdy użytkownik
  chce sprzedać / wystawić / dodać coś na OLX, wrzuca zdjęcia przedmiotu do sprzedaży,
  albo prosi o ogłoszenie, wycenę lub opis na OLX.
---

# OLX listing

Zdjęcia + ewentualne notatki → gotowe, opublikowane ogłoszenie na OLX. Wszystkie teksty dla kupujących piszesz **po polsku**.

Skrypty są w `scripts/` obok tego pliku (ścieżkę bierzesz z "Base directory" skilla).
Dane ogłoszeń trzymasz poza repo, w `~/olx-listings/`.

## 1. Zbierz dane wejściowe

- **Zdjęcia muszą być plikami na dysku**, bo trzeba je wgrać na OLX. Jeśli użytkownik wkleił je tylko do czatu, poproś o ścieżkę do folderu albo plików (wystarczy przeciągnąć folder do terminala).
- Notatki od użytkownika (stan, wady, co jest w zestawie, miasto, wysyłka, oczekiwana cena) są **ważniejsze niż Twoje wnioski ze zdjęć**.
- Utwórz folder roboczy i przygotuj zdjęcia (kolejność argumentów to kolejność zdjęć, a pierwsze zostaje zdjęciem głównym):
  ```sh
  DIR=~/olx-listings/$(date +%F)-<krotki-slug>
  <base>/scripts/prepare_photos.sh "$DIR/photos" <zdjecia_lub_folder...>
  ```
- Obejrzyj przygotowane zdjęcia (Read na `$DIR/photos/*.jpg`). Jako pierwsze ustaw najlepsze ujęcie całego przedmiotu: przemianuj pliki albo uruchom skrypt ponownie z inną kolejnością.

## 2. Rozpoznaj przedmiot

Ustal ze zdjęć i notatek: co to jest, markę, model, rozmiar lub wariant, kompletność, widoczne wady i stan.
- Model, numer seryjny czy rok odczytuj z tabliczek, etykiet i paragonów, jeśli są na zdjęciach.
- **Nie wymyślaj specyfikacji.** Jeśli nie znasz modelu, a ma on wpływ na cenę, zadaj jedno konkretne pytanie. Możesz też sprawdzić model w sieci, ale w opisie podajesz tylko to, co jest potwierdzone.
- Jeśli brakuje miasta, a nie ma go w `~/olx-listings/defaults.json`, zapytaj o nie raz i zapisz w tym pliku (`{"city": "...", "shipping": true}`).

## 3. Wyceń

1. Znajdź 10–20 aktywnych ogłoszeń **tego samego modelu w podobnym stanie**: `https://www.olx.pl/oferty/q-<marka-model>/`. Otwórz stronę w przeglądarce (read_page) albo pobierz ją narzędziem do stron. Odrzuć ogłoszenia innego modelu, części, zestawy oraz oferty "kupię".
2. Policz cenę:
   ```sh
   node <base>/scripts/price.mjs <ceny oddzielone spacją>
   ```
   Skrypt odrzuca po 10% skrajnych cen z obu stron i zwraca cenę około 5% powyżej średniej, zakończoną na 9 (np. 349).
3. Jeśli znajdziesz mniej niż 3 porównywalne ogłoszenia, powiedz to wprost i podaj przedział z uzasadnieniem zamiast udawanej precyzji. Cena podana przez użytkownika jest ważniejsza niż Twoja sugestia, ale jeśli mocno odbiega od rynku, zaznacz to.

## 4. Napisz szkic i poproś o akceptację

Pisz według [references/copywriting.md](references/copywriting.md): tytuł do 70 znaków, ustrukturyzowany opis i check-lista jakości.

Zapisz `$DIR/listing.json`:
```json
{ "title": "", "description": "", "categoryHint": "Elektronika > Telefony > Smartfony",
  "price": 349, "negotiable": true, "condition": "używane", "city": "", "shipping": true,
  "photos": ["photos/01.jpg"], "comparables": [{"title": "", "price": 0, "url": ""}],
  "status": "draft" }
```

Pokaż użytkownikowi tytuł, opis (w bloku ```text), cenę z krótkim uzasadnieniem (mediana i zakres, liczba porównań, 2–3 linki), kategorię, stan, miasto, wysyłkę i kolejność zdjęć. Zapytaj:
- **„publikuj”**: wypełniasz formularz i klikasz „Dodaj ogłoszenie”,
- **„wypełnij”**: wypełniasz formularz i zatrzymujesz się przed publikacją,
- albo poprawki: nanosisz je i pokazujesz szkic ponownie.

**Nic nie trafia na OLX bez jednej z tych dwóch odpowiedzi.**

## 5. Opublikuj w przeglądarce

Postępuj według [references/publishing.md](references/publishing.md). Najważniejsze zasady:
- Działasz na koncie zalogowanym w Chrome użytkownika. Nie wpisujesz haseł; jeśli trzeba się zalogować, poproś użytkownika.
- **Nigdy nie wybierasz płatnych opcji** (wyróżnienia, pakiety, podbicia) i niczego nie opłacasz. Jeśli publikacja wymaga płatności (np. limit darmowych ogłoszeń w kategorii), zatrzymaj się i powiedz to.
- Przed kliknięciem „Dodaj ogłoszenie” sprawdź w formularzu (read_page lub zrzut ekranu), że tytuł, cena, kategoria, liczba zdjęć i lokalizacja zgadzają się z `listing.json`.

## 6. Zapisz wynik

Po publikacji ustaw w `listing.json` `"status": "published"`, `"url"` i `"publishedAt"`, a potem dopisz jedną linię do `~/olx-listings/log.jsonl`:
```json
{"date":"2026-12-12","title":"...","price":349,"url":"https://www.olx.pl/d/oferta/...","dir":"~/olx-listings/..."}
```
Na koniec podaj użytkownikowi link do ogłoszenia. Jeśli OLX skierował je do moderacji albo czegoś nie udało się ustawić, powiedz to wprost.
