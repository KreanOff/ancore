# Lucide

Lokalny podzbiór źródłowych SVG z paczki
[`lucide-static` 0.577.0](https://www.npmjs.com/package/lucide-static/v/0.577.0).
[Licencje ISC i MIT](LICENSE).

Kontury używają pola 24 × 24, zaokrąglonych końców i połączeń oraz
grubości 1,7. `icons.js` zawiera glify i ich mapowanie.
Osobne SVG obsługują kontrolki CSS. Generator zapisuje także konturowe
odpowiedniki ikon katalogu w `documents.svg` na podstawie
[mapy typów plików](../../../frontend/app/src/documents/fileIcons.json).
React i pierwszy render Django używają [ikon Marathon](../../img/documents/marathon.svg).
React korzysta z mapy Lucide, jeśli powłoka nie przekazuje adresu arkusza Marathon.

## Odtworzenie zestawu

```sh
curl -fL https://registry.npmjs.org/lucide-static/-/lucide-static-0.577.0.tgz -o /tmp/lucide-static-0.577.0.tgz
python scripts/assets/build_lucide_icons.py /tmp/lucide-static-0.577.0.tgz
```

Wersja i suma SHA-256 archiwum są przypięte w
[`build_lucide_icons.py`](../../../scripts/assets/build_lucide_icons.py).
Nazwy aplikacji określa [mapowanie](../../../scripts/assets/lucide-icon-map.json).
Prefiks `filled:` włącza wypełnienie glifu (np. `star-filled` → `filled:star`).
Po regeneracji zaktualizuj wersję importu `icons.js` w obu szablonach bazowych.
