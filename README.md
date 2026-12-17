# BlenderPhone

Przeglądarkowa gra imprezowa dla artystów 3D. Od 1 do 8 osób modeluje na czas w Blenderze, przekazuje sobie prace i ogląda finał w 3D. Siedem trybów: Speed Modeling, Telephone, Evolution, Frankenstein, Memory, Sabotaż i Production Pipeline.

**Zagraj:** https://plyta-git.github.io/BlenderPhone/

- [Jak grać i zasady trybów](MODES.md)
- [Dodatek do Blendera: instalacja, prywatność, testy](addon/README.md)
- [Protokół gry i dodatku (dla programistów)](PROTOCOL.md)

## Szybki start

1. Otwórz stronę, wpisz pseudonim i załóż pokój. Wyślij znajomym link do pokoju.
2. Każdy gracz pobiera **BlenderPhone.zip** ze strony i instaluje go w Blenderze 4.3 lub nowszym (**Edycja → Preferencje → Dodatki → Instaluj z dysku…**).
3. W Blenderze: **N → BlenderPhone → Włącz i kopiuj kod**, potem wklej kod w panelu dodatku na stronie pokoju.
4. Gospodarz wybiera tryb i czas, na początek Speed Modeling, 5 minut. Start.

Bez dodatku też da się grać: gotowy plik GLB można przesłać ręcznie na stronie.

## Jak to działa i co kosztuje

Hosting i gra na żywo to dwie osobne rzeczy. Obie są darmowe i nie wymagają karty.

| Część | Gdzie działa |
| --- | --- |
| Strona (HTML, JS, dodatek ZIP) | GitHub Pages, statyczne pliki z tego repozytorium |
| Logika rozgrywki | W przeglądarce gospodarza pokoju |
| Połączenia między graczami | WebRTC peer-to-peer. Do zestawienia połączenia służy publiczny serwer sygnalizacji PeerJS i publiczny STUN Google |
| Modele GLB | Przesyłane tylko między uczestnikami. Nie trafiają na żaden serwer ani do repozytorium |
| Dodatek Blendera | Lokalny serwer HTTP na `127.0.0.1`, z którym rozmawia karta gry |

## Ograniczenia

- Gospodarz musi mieć otwartą kartę do końca gry. Gdy ją zamknie, pokój znika razem z pracami.
- Brak serwera TURN. Niektóre sieci firmowe, szkolne lub z restrykcyjnym NAT mogą uniemożliwić połączenie. Najlepiej działa w sieci domowej lub mobilnej.
- Darmowy serwer PeerJS bywa chwilowo niedostępny. Wtedy spróbuj ponownie za chwilę.
- Limit modeli: 6 MiB na plik i 96 MiB na całą partię, w dużych pokojach mniej.
- Dodatek łączy się ze stroną przez sieć lokalną. Przeglądarka może poprosić o zgodę na dostęp do urządzeń lokalnych. Testowano w Chrome na Windows z Blenderem 5.3.1.
- Blokady w Sabotażu dotyczą skrótów w widoku 3D. Menu i skrypty nadal działają.

## Rozwój

Bez kroku budowania: strona to moduły ES z `src/` i gotowe biblioteki w `vendor/`.

```sh
npm install
npm start                    # http://127.0.0.1:4173 (PORT zmienia port)
npm test                     # testy silnika gry
node tests/ui.js [URL]       # interfejs w Chrome, wszystkie tryby
node tests/network.js [URL]  # trzy przeglądarki przez prawdziwe WebRTC
python addon/package.py      # buduje BlenderPhone.zip
```

`npm run build` odświeża `vendor/` z `node_modules`. Testy dodatku opisuje [addon/README.md](addon/README.md).

Licencje bibliotek: `vendor/LICENSES.txt`, czcionka Space Grotesk: `fonts/LICENSE`.
