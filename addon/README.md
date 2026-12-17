# BlenderPhone w Blenderze

Pobierz [BlenderPhone.zip](../BlenderPhone.zip). To klasyczny dodatek do Blendera od wersji 4.3. Testy wykonano na Blenderze 5.3.1 w Windows. Nie wymaga instalacji serwera ani pakietów Pythona.

## Pierwsze połączenie

1. Zapisz swoją pracę. Do gry otwórz **osobny pusty projekt**. Dodatek tworzy nowe sceny w bieżącym projekcie i zostawia je po grze, żeby można było zachować modele. Nie zapisuje projektu na dysku.
2. W Blenderze otwórz **Edycja → Preferencje → Dodatki → menu ▾ → Instaluj z dysku…**. Wybierz ZIP bez rozpakowywania. Włącz BlenderPhone.
3. W widoku 3D naciśnij **N → BlenderPhone**. Przeczytaj zakres wysyłki. Kliknięcie **Włącz i kopiuj kod** uruchamia lokalny odbiornik i kopiuje kod do schowka.
4. W pokoju gry otwórz panel dodatku i wklej skopiowany kod. Jeśli przeglądarka zapyta o dostęp do sieci lokalnej, zezwól dla strony gry. **Zachowaj kod dla siebie**. Znajomym wyślij tylko link do pokoju.
5. Zostaw stronę otwartą. Gdy zacznie się modelowanie, Blender przełączy okno na nową scenę. W Evolution i Production Pipeline automatycznie wczyta poprzednią pracę, jeśli jest dostępna i obsługiwana.

## Podczas gry

- Panel N pokazuje pełny temat i ograniczenia. Zegar pozostaje w widoku 3D po ukryciu panelu.
- Kliknij **Wyślij model** lub poczekaj. Po upływie czasu modelowania trwa jeszcze **20 sekund** edycji. Gdy odliczanie dobiegnie końca, dodatek rozpoczyna eksport bez okna potwierdzenia. Przekazanie do strony i uczestników wymaga dodatkowego czasu. Wcześniejsze zgłoszenie wyłącza automatyczną wysyłkę tej rundy.
- GLB zawiera widoczne w aktywnej warstwie sceny gry siatki, powierzchnie, krzywe i tekst 3D po zamianie na trójkąty z modyfikatorami, podstawowe kolory, chropowatość, metaliczność i światła. Widoczny obiekt trafia w całości, również z elementami ukrytymi w trybie edycji. Światła obszarowe stają się punktowymi. Wygląd może różnić się od renderu w Blenderze.
- Eksporter pomija nazwy obiektów, tekstury, animacje, kamery, pliki źródłowe, ścieżki i metadane. Nie używaj prywatnych danych w scenie gry. Skopiowana do niej geometria i napisy mogą zostać udostępnione uczestnikom.
- Zbyt duża lub pusta praca, przełączenie na inną scenę oraz powiązania z wcześniej istniejącymi obiektami, siatkami, krzywymi, światłami lub bibliotekami mogą zatrzymać eksport. Sprawdź limit na stronie, uprość model i wyślij ponownie przed zamknięciem zbiórki. Możesz też ręcznie przesłać samodzielny GLB na stronie. Samodzielnie sprawdź jego zawartość.
- Importer tworzy edytowalne siatki trójkątów, proste materiały i światła. Nie odtwarza modyfikatorów, tekstur, hierarchii ani animacji. Nie otwiera plików zewnętrznych. Przy problemach pobierz poprzedni GLB na stronie i skorzystaj z importera glTF Blendera. Graj z zaufanymi osobami.
- Sabotaż blokuje wskazane skróty w widoku 3D sceny gry, np. **Ctrl+Z**, **Shift+D**, **S**, **E**. Menu, niestandardowe skróty i skrypty mogą wciąż wywołać operatory. Dodatek nakłada własne skróty z warunkiem aktywacji i nie zmienia skrótów użytkownika.

## Kończenie sesji i diagnoza

Po rundzie wrócisz do poprzedniej sceny, jeśli aktywna była scena gry. **Rozłącz** w panelu N zatrzymuje automatyczną wysyłkę i wyłącza lokalny odbiornik. Po 8 sekundach bez kontaktu ze stroną dodatek sam rozłącza sesję i przywraca skróty. Przy ponownym połączeniu w tej samej rundzie może powstać nowa scena. W takiej sytuacji zachowaj poprzednią pracę i w razie potrzeby wyślij ją ręcznie.

Odbiornik działa na `127.0.0.1`, na jednym z portów 38471–38570, i wymaga losowego sekretu dla sesji. Akceptuje stronę `https://plyta-git.github.io` oraz lokalne serwery HTTP na `localhost` i `127.0.0.1`. Dostęp do urządzeń lokalnych lub połączeń z HTTP może być zablokowany przez politykę przeglądarki. Spróbuj aktualnego Chrome na tym samym komputerze, sprawdź uprawnienia witryny albo skorzystaj z ręcznego przesyłania.

## Budowanie i testy

Uruchom w katalogu repozytorium. Przykład zakłada `blender` i `python` w PATH.

```sh
python addon/package.py
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python addon/test_blender.py
```

Test pakuje się niezależnie od npm. Skrypt testowy ładuje ZIP, sprawdza HTTP, izolację scen, eksport z modyfikatorem i w trybie edycji, zgodność z wbudowanym importerem, ponowny import przez dodatek, brak duplikatów, zegar i rozłączenie.

Test współpracy z Chrome wymaga zależności projektu, Chrome i serwera uruchomionego przez `npm start`. W drugiej konsoli uruchom `node addon/test_browser.mjs`. Zmienna `BLENDER` może wskazywać pełną ścieżkę do programu. Test prowadzi pełną rundę 30 + 20 sekund na silniku gry i sprawdza, czy pojedynczy automatycznie przesłany GLB trafił do galerii.

Do testu skrótów uruchom osobną instancję z pustą konfiguracją i osobnym katalogiem tymczasowym na pliki odzyskiwania. Poniższe polecenia PowerShell wykonaj w nowej konsoli z katalogu projektu. Test zamknie uruchomioną przez siebie instancję.

```powershell
$env:TEMP = (New-Item -ItemType Directory -Force .local).FullName
$env:TMP = $env:TEMP
$env:BLENDER_USER_CONFIG = Join-Path $env:TEMP 'empty-config'
blender --factory-startup --disable-autoexec --enable-event-simulate --no-window-focus --python-exit-code 1 --python addon/test_shortcuts.py
```
