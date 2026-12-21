# Publikacja przez Claude in Chrome

Najpierw załaduj skill `anthropic-skills:chrome-browser` i jedną ToolSearch narzędzia
`tabs_context_mcp, tabs_create_mcp, navigate, read_page, find, form_input, computer` oraz
wszystkie narzędzia do wgrywania plików, które oferuje rozszerzenie (np. `upload_image` / `file_upload`).
Jeśli rozszerzenie nie odpowiada, powiedz o tym użytkownikowi i zaproponuj tryb „tylko szkic” (patrz niżej).

## Kroki

1. `tabs_context_mcp`, potem nowa karta i `https://www.olx.pl/adding/` (formularz „Dodaj ogłoszenie”).
   Jeśli pojawi się logowanie, poproś użytkownika, żeby zalogował się w tej karcie, i poczekaj.
2. **Tytuł**: wpisz `title`. OLX zaproponuje kategorie na podstawie tytułu.
3. **Kategoria**: wybierz propozycję najbliższą `categoryHint`. Jeśli żadna nie pasuje, użyj „Wybierz inną kategorię” i przejdź drzewo.
   Po wybraniu kategorii mogą pojawić się dodatkowe pola (marka, model, rozmiar, stan). Wypełnij je danymi z `listing.json`, a pozostałe zostaw puste.
4. **Zdjęcia**: wgraj `photos/01.jpg…` w tej kolejności (patrz sekcja niżej).
5. **Opis**: wklej `description` bez zmian, zachowując nowe linie.
6. **Cena**: wybierz „Cena”, wpisz `price` i zaznacz „Do negocjacji”, jeśli `negotiable`.
7. **Stan**: Nowe albo Używane.
8. **Lokalizacja**: `city`. Wybierz miasto z listy podpowiedzi, a nie tylko wpisany tekst.
9. **Przesyłka OLX**: jeśli `shipping`, włącz ją i wybierz najmniejszy pasujący rozmiar paczki. Jeśli rozmiar jest niejasny, zapytaj użytkownika.
10. Dane kontaktowe zostaw domyślne z konta.
11. **Weryfikacja**: read_page lub zrzut ekranu całego formularza, porównanie z `listing.json`, poprawa różnic.
12. Przy odpowiedzi „wypełnij” zatrzymaj się tutaj i powiedz użytkownikowi, że formularz czeka w karcie.
    Przy „publikuj” kliknij **„Dodaj ogłoszenie”**.
13. Na ekranie po publikacji OLX proponuje płatne wyróżnienia. **Pomiń je** („Nie, dziękuję”, „Pomiń”, albo przejdź do „Moje ogłoszenia”).
14. Odczytaj link do ogłoszenia z „Moje ogłoszenia” (aktywne lub oczekujące) i zamknij karty, które otworzyłeś.

## Zdjęcia: wgrywanie i plan B

- Jeśli rozszerzenie ma narzędzie, które wgrywa lokalny plik do `input[type=file]`, użyj go, podając ścieżki z `$DIR/photos/`.
- Jeśli nie ma (albo wgrywanie się nie udaje po 2 próbach), **nie kombinuj dalej**. Wypełnij resztę formularza, uruchom
  `open "$DIR/photos"` (Finder) i poproś użytkownika, żeby przeciągnął zdjęcia do pola zdjęć w kolejności 01, 02, … .
  Gdy potwierdzi, sprawdź liczbę zdjęć w formularzu i kontynuuj.
- Zanotuj w `listing.json` (`"photoUpload": "auto" | "manual"`), która metoda zadziałała. To podstawa do usprawnień skilla.

## Kiedy się zatrzymać i zapytać

- Formularz wygląda inaczej niż opisano powyżej, a pole wymagane jest niejasne.
- OLX żąda płatności za publikację (limit darmowych ogłoszeń w kategorii).
- Komunikat moderacji lub odrzucenia: pokaż jego treść, zaproponuj poprawkę i nie ponawiaj publikacji bez zgody.
- Ta sama akcja nie działa 2–3 razy.

## Tryb „tylko szkic” (bez przeglądarki)

Podaj tytuł i opis w osobnych blokach ```text, gotowe do skopiowania, razem z ceną, kategorią i folderem zdjęć (`open "$DIR/photos"`).
Ustaw w `listing.json` `"status": "draft-manual"`.
