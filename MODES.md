# Jak grać w BlenderPhone

Zaproś od jednej do siedmiu osób. Możesz też zacząć samodzielnie, by sprawdzić dodatek i przećwiczyć wysyłkę. Przed startem wybierzcie różne pseudonimy. Gospodarz wybiera tryb, czas modelowania od 30 sekund do 30 minut i opcjonalnie własny temat. Na pierwszą grę polecamy **Speed Modeling, 5 minut**.

## Co dzieje się po starcie

1. **Modelowanie.** Sprawdź temat i zegar. Z dodatkiem pracuj w nowej scenie gry. Możesz wysłać model z panelu BlenderPhone lub wybrać na stronie samodzielny plik GLB. Gra przyjmie tylko pierwsze poprawne zgłoszenie od danej osoby w rundzie. Wcześniejsza wysyłka jest ostateczna.
2. **Ostatnie 20 sekund.** Po głównym odliczaniu masz dokładnie 20 sekund na poprawki i ręczną wysyłkę. Po ich upływie połączony dodatek automatycznie rozpoczyna eksport z aktywnej sceny gry, jeśli model jeszcze nie został wysłany. Bez dodatku plik musisz wysłać samodzielnie przed końcem odliczania.
3. **Odbieranie prac.** Gospodarz czeka na transfery do 25 sekund. Jeśli wszystkie osoby online przesłały prace, gra przechodzi dalej od razu. Duże pliki, wstrzymanie karty przeglądarki lub długi eksport mogą spowodować utratę zgłoszenia. Zostaw otwartą stronę i unikaj usypiania komputera.
4. **Pokaz.** Po ostatniej rundzie gospodarz zmienia slajdy całej grupie. Każdy obraca model we własnym widoku. Gdy miniecie ostatni slajd, zobaczycie głosowanie albo od razu podsumowanie.
5. **Głosowanie.** W Speed Modeling, Memory i Sabotażu wystarczą dwie zgłoszone prace. Każdy ma jeden głos na cudzy model. Głosowanie trwa do 45 sekund i kończy się wcześniej, gdy zagłosują wszyscy obecni. Przy remisie zwycięstwo jest wspólne. Jeśli nikt nie zagłosuje, nikt nie wygrywa.

## Siedem sposobów na partię

### Speed Modeling

Wszyscy dostają ten sam temat. Spróbuj rozpoznać przedmiot po samej sylwetce, zanim dodasz drobne elementy. Po jednej rundzie porównajcie pomysły i zagłosujcie.

### Telephone

Każdy zaczyna od opisu własnego pomysłu w maksymalnie 180 znakach. Wspólny temat może zainspirować pierwszy opis. Następna osoba widzi opis i modeluje obiekt, kolejna widzi tylko ten model i pisze nowy opis. Każdy etap przesuwa wszystkie historie o jedno miejsce. Kiedy zabraknie ogniwa, odbiorca wymyśla nowy pomysł. W finale prześledzicie każdą historię od pierwszego do ostatniego zdania.

- Dla 2–3 osób zagracie 3 rundy, dla 4–5 osób 5 rund, dla 6–7 osób 7 rund, a w ósemkę 9 rund.
- Na opis jest maksymalnie minuta, a przy krótszym ustawieniu tyle czasu, ile na modelowanie. Runda tekstowa kończy się, kiedy wszyscy obecni wyślą opis lub skończy się czas. Dodatkowe 20 sekund dotyczy tylko modelowania.

### Evolution

Każdy zaczyna własny model. Po każdej rundzie edytujecie prace sąsiadów. Bez własnego tematu każda historia dostaje inne hasło. W grupie gracie po jednej rundzie na osobę, a solo dwie rundy. Galeria pokazuje zmiany po kolei dla każdego modelu.

### Frankenstein

Gracie równocześnie przez jedną rundę. Każdy tworzy jedno piętro tej samej postaci. W trzy osoby będą to nogi, tułów i głowa. **Każdy buduje lokalnie od Z = 0 do Z = 2**, nawet jeśli tworzy głowę. Przód postaci skieruj w stronę ujemnej osi Y. Na granicy z sąsiednim piętrem wykonaj okrągłe połączenie o promieniu 0,5 jednostki, wyśrodkowane na osi Z. Zostaw początek układu współrzędnych na dole części. Gra sama przesunie piętra w pionie. Na końcu pokazu zobaczycie złożoną postać. Miejsce brakującej części pozostanie puste.

### Memory

Przez 12 sekund wspólnie oglądacie w przeglądarce ten sam losowy obiekt. Potem wzór znika i każdy odtwarza go z pamięci. Zwróć uwagę na proporcje, kolory i położenie elementów. Wzór wraca w finale. Ten tryb pomija ustawienie tematu.

### Sabotaż

Zasady Speed Modeling z utrudnieniami. Po jednej czwartej czasu blokuje się pierwszy skrót, w połowie zastępuje go kolejny, a w ostatniej ćwiartce i podczas dodatkowych 20 sekund obowiązują dwa pozostałe. Kolejność jest losowana wspólnie dla grupy. Gra używa skrótów cofania, duplikowania, skalowania i wyciągania. Dodatek przechwytuje je w widoku 3D sceny gry do wysłania pracy lub końca odliczania. Inne sposoby uruchamiania narzędzi mogą pozostać dostępne. Przy ręcznej wysyłce bez dodatku sami przestrzegacie zasad.

### Production Pipeline

Wszyscy zaczynają z własną sceną. Po każdym etapie wszystkie sceny przechodzą do kolejnej osoby. Powstaje tyle scen, ilu jest uczestników, a cała grupa gra cztery rundy niezależnie od składu.

| Runda | Co robisz |
| --- | --- |
| 1. Modelowanie | Zbuduj sylwetkę i główne bryły. |
| 2. Materiały | Nadaj bryłom kolory i zróżnicuj powierzchnie. |
| 3. Oświetlenie | Ustaw światło główne i podkreśl kontury. |
| 4. Prezentacja | Dodaj podstawkę lub scenografię i dopracuj kompozycję. |

## Przekazywanie i limity

W Evolution i Production Pipeline dodatek wczytuje poprzedni GLB do nowej sceny. Można też pobrać go na stronie i samodzielnie zaimportować. Edytujesz wyeksportowaną geometrię. Historia modyfikatorów i pełny projekt Blendera zostają u autora. Jeśli pominiecie etap, kolejna osoba dostanie ostatnią dostępną wersję. Gdy żadna wersja nie dotarła, zacznie od zera.

Gra przeznacza do 96 MiB na binarne modele z jednej partii. Limit pliku to najwyżej 6 MiB, a w dużych pokojach z wieloma rundami odpowiednio mniej. Przykładowo w Evolution dla ośmiu osób przypada 1,5 MiB na plik. Aktualny limit sprawdzisz w pokoju. Usuń zbędną geometrię przed eksportem.

Graj z zaufanymi znajomymi. Gospodarz przetwarza wszystkie zgłoszenia na swoim urządzeniu. Pamiętaj, że uczestnicy mogą zachować otrzymane prace. Gdy gospodarz przerwie grę lub wróci do pokoju po finale, historia przestanie być dostępna w grze.
