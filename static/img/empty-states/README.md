# Ilustracje pustych stanów

Ilustrowane puste widoki współdzielą pole do 440 × 330 px
(`tasks-empty-state--illustrated`). Pod ilustracją mają duży nagłówek i mniejszy
opis. `EmptyState.tsx` używa
`spaces-empty.webp` dla katalogów, zawartości Dysku i Dokumentów,
`for-you-tasks-empty.webp` dla list zadań i tagów,
`for-you-assigned-empty.webp` dla list osób oraz `for-you-worked-empty.webp`
dla osi czasu.

## Aktualny zestaw Material Design 3

Zestaw łączy błękitne tonalne warstwy, zaokrąglone sylwetki i motywy
odpowiednie dla widoków. Dziewięć obrazów utworzył wbudowany ImageGen w
osobnych generacjach, po jednej na plik. Przezroczyste płótna zachowują
proporcje 4:3 i dotychczasowe wymiary. Eksport WebP zachowuje kanał alfa.
Sekcja „Wybór dysku” opisuje ilustrację, która wyznaczyła styl zestawu.

Wspólna część promptu

```text
Use case: illustration-story. Create one original decorative empty-state illustration alone for Ancore, a Polish productivity web app. Cohesive Material Design 3 art direction: highly readable rounded geometric silhouettes, modern vector-like planar forms, two or three tonal planes, a slight three-quarter angle, soft matte surfaces, restrained subtle contact shadow. Use a mostly icy blue, sky blue and medium periwinkle-blue palette with navy only in short small details; keep contrast calm on white. A selected accent may highlight meaning. Two or three closely grouped objects with a clear primary silhouette, medium visual density, all in a single landscape cluster about 1.5:1. Fully visible centered composition with breathing space; silhouette fills about 80 percent of width. Transparent background with genuine alpha, no opaque pixels beyond the objects and faint local shadow. No text, letters, readable symbols, numbers, logos or watermark. No interface mockup, opaque outer tile, border, vignette, extra floating decorative ornaments or people.
```

Temat dodany do wspólnego promptu dla każdego pliku

- `spaces-empty.webp` — Subject: a project-coordination space. One broad light sky-blue rounded workspace board with two visibly distinct vertical groups of short rounded blank strips, plus two offset project cards nestled to the right in a tight overlap. One muted teal strip is the only accent. Make the workspace board substantially wider than either card.
- `dashboard-empty.webp` — Subject: an empty customizable dashboard. A wide blue dashboard board with a large pale-blue tile on the left containing a simple three-bar chart, and two smaller distinct rounded blank metric widgets vertically on the right, one with a tiny powder-blue circular gauge. A short golden yellow highlight on one bar only. Single composition, direct front readable with subtle angle.
- `gadget-column-empty.webp` — Subject: an empty widget slot. Two overlapping rounded widget tiles, a pale tall slim placeholder behind and a smaller horizontal blue tile in front with a simple recessed plus sign. No dashboard frame. Medium-blue accent on plus; looks crisp at small display sizes.
- `filters-empty.webp` — Subject: a saved search with filtering. A large sky-blue rounded funnel at a slight tilt, set in front of two stacked pale filter-rule sheets with a few blank horizontal lines. A small muted teal selection chip overlaps the lower paper edge. Make the funnel unmistakeable and visually dominant.
- `for-you-tasks-empty.webp` — Subject: a to-do list. One large pale sky-blue vertically oriented rounded clipboard, with a medium-blue clasp and three simple horizontal line marks, paired with a smaller solid-blue round badge containing a bold pale check mark in the lower-right. A light lavender clasp highlight is acceptable.
- `for-you-assigned-empty.webp` — Subject: work assigned to the viewer. One lightly tilted pale blue task assignment card with blank abstract horizontal strips, plus a prominent round blue badge with a simple pale user profile silhouette of head and shoulders, overlapping the right side. Soft lavender may accent one strip. No clipboard clasp, check mark or other icon.
- `for-you-starred-empty.webp` — Subject: favorite work items. One light-blue partly open tilted file folder with one pale card tucked inside; a single large softly rounded warm yellow five-point star overlaps its lower-right. Star is the first thing you see. No disk drive, no extra star.
- `for-you-worked-empty.webp` — Subject: recent work. One large round sky-blue clock showing simple hands and tiny cardinal marks, overlapping a small pale blue notebook with a couple of short blank lines; one cobalt pencil tucked across the right corner. No lettering or digits. Clock dominates.
- `for-you-viewed-empty.webp` — Subject: recently viewed work. Two overlapping pale blue document sheets with short blank blue graphic lines; one prominent sea-blue circular badge with a clean pale eye shape and medium-blue iris, overlapped at the lower right. The eye is the dominant motif. No magnifying glass.

## Pusty indeks Dysków

`drives-empty.webp` jest ilustracją stanu „Utwórz pierwszy dysk” na indeksie
Dysków. Ma rozmiar 880 × 660 px i przezroczyste
tło. Po wygenerowaniu wbudowanym narzędziem imagegen dopasowano przezroczyste
marginesy do wspólnego pola ilustracji i zapisano obraz jako WebP (quality=90).

Prompt użyty do wygenerowania

```text
Use case: illustration-story. Create one standalone decorative empty-state illustration for the Polish Ancore web app screen called “Wybierz dysk” (choose a storage drive). Asset only. Subject: a small friendly physical data drive in the foreground with a single partly open file folder tucked just behind it, making storage and files immediately legible. Original Material Design 3-inspired illustration, clean flat vector-like construction, softly rounded geometric shapes, one restrained subtle layer of visual elevation, three-quarter angle kept subtle. Drive is a rounded light icy-blue elongated rectangle with a slightly darker side and one small blue status light. The folder is pale sky blue with a medium blue accent, deep slate blue only in small details. A few exceptionally restrained tonal details, graphic hierarchy readable at 150 pixels wide; no decorative sparkles, no dots outside the silhouette, no lettering or marks, no captions or UI, no logo. Center the paired objects as a single tightly composed compact cluster, landscape silhouette about 1.65:1, straight and balanced, filling most of the canvas width. Real transparent background, no solid backdrop, no scene or material outside the two objects except a very faint small contact shadow if needed. No card or circular backdrop, no white border or matte. Pixel-crisp edges, calm practical enterprise-product feel.
```

## Pusta lista Workspace

`workspaces-empty.webp` przedstawia otwarty folder z kartami zespołu.
Wygenerowano ją we wbudowanym ImageGen z `filters-empty.webp` jako referencją
stylu i zapisano jako WebP 720 × 540 px z kanałem alfa (quality=90).

```text
Use case: illustration-story. Create one original standalone decorative empty-state illustration for the Workspace directory in Ancore, a Polish productivity web app. Use the supplied funnel illustration solely as reference for its light icy blue, sky blue and medium cobalt tonal palette and clean soft rounded Material Design 3 geometry. Subject: a large open icy blue workspace folder viewed at a slight three-quarter angle. Two overlapping rounded pale blue team cards tucked inside. A single small medium-blue circular badge showing two simple pale head-and-shoulder silhouettes overlaps the folder's lower-right corner, to suggest a shared place of work. The folder is the largest object. Use soft matte planes with crisp readable edges, limited restrained tonal depth and a very small local contact shadow, with muted teal allowed on one small strip. Compact centered landscape cluster, visible around 74% canvas width, with generous clear margins. True transparent alpha. No typography, letters, digits, logo, background tile, interface mockup, realistic people, extra floating decorative ornaments or checkerboard. Output only the illustration asset.
```

## Puste listy linków do dołączenia

`invite-links-empty.webp` przedstawia ogniwa linku i kartę zaproszenia
w ustawieniach Workspace, Przestrzeni i Pulpitu. Wariant
`drive-invite-links-empty.webp` łączy ogniwa z motywem dysku.
Obie ilustracje wygenerowano w ImageGen z `drives-empty.webp` jako
referencją stylu i zapisano jako WebP 720 × 540 px z kanałem alfa.

Prompt dla list linków Workspace, Przestrzeni i Pulpitu

```text
Create an original standalone decorative empty-state illustration for “Linki do dołączenia” (join links / invitation URLs) in the settings of Ancore, a Polish productivity web app. Use the supplied Ancore illustration only as a visual style reference for its icy-blue, sky-blue, medium-blue colors, friendly rounded flat Material Design 3 geometry and clean layered matte surfaces. Subject: two bold, perfectly readable open-centered interlocking rounded oblong hyperlink chain loops in two different blues, angled diagonally from lower left to upper right. Set them in front of one small light ivory-blue rounded blank invitation card tucked diagonally behind the chain on the right, with at most two short abstract pale blue marks. No drive; this artwork is for inviting people to any workspace, space or dashboard. Crisp distinct edges and no ambient bloom, halo, glow or background gradients. Only a tiny subtle local contact shadow where objects touch, if needed. The objects fill about 78 percent width in a landscape centered grouping. Keep the surrounding canvas and visible holes truly transparent, with all objects fully visible and clear margins. Transparent alpha background. No page mockup, tile, caption, letters, digits, logo, people, sparkle or watermark.
```

Prompt dla listy linków Dysku

```text
Create one original standalone decorative empty-state illustration for the 'Linki do dołączenia' tab in the settings of a drive in Ancore, a Polish productivity web app. Use the supplied Ancore drive illustration solely as a style and palette reference. Subject: two large interlocking rounded oblong hyperlink chain loops, one icy sky blue and one medium blue, tilted diagonally as a single readable unit in the foreground, with a much smaller pale blue storage drive neatly tucked behind/below the links to connect the idea to entering a shared drive. Friendly clean Material Design 3 geometry, smooth soft two- or three-tone planar surfaces, lightly rounded edges, restrained depth and contact shadow, limited icy blue / sky blue / medium periwinkle palette, dark navy limited to tiny details. Compact landscape silhouette, visually centered with all elements fully visible and clear transparent surrounding margins, legible at small sizes on white or dark app backgrounds. Genuine transparent alpha background, no solid surface or outer tile. Illustration only, no UI, lettering, numerals, branding, people, floating decorations or watermark.
```

## Pusty czat zadania

`task-comments-empty.webp` przedstawia dwa dymki rozmowy w odcieniach błękitu.
W ImageGen użyto grafik podzadań (`for-you-tasks-empty.webp`) i dziennika pracy
(`for-you-worked-empty.webp`) jako referencji stylu. Ilustrację zapisano
jako WebP 720 × 540 px z kanałem alfa.

```text
Use case: style-transfer. Rework image 1, the chat empty-state asset, using images 2 and 3 as the authoritative style references. Preserve only the concept of two overlapping speech bubbles. Match the references' exact icy-blue, sky-blue and cobalt palette and clean vector-like construction. Build the two speech bubbles as slightly angled, flat-faced rounded geometric panels with narrow darker blue side faces, crisp edges, restrained two-tone depth and almost flat color on the broad faces. Main bubble a pale icy-blue front with three flat medium-blue dot marks. Smaller overlapping bubble a saturated reference blue with two short flat icy-blue bars. Keep both recognizable pointed speech tails. Ground the pair at approximately the same baseline as the clock and clipboard with a small restrained blue contact shadow. On a landscape 4:3 canvas, the pair should span about 66 percent of the canvas width and 65 percent of its height, centered horizontally. Use the same transparent top and bottom breathing room as the style references. True transparent alpha. Avoid puffy clay, inflated or pillowy faces, glossy bevels, strong gradients, raised dots, cream, lavender, green, floating accents, background, text, interface, and checkerboard. Output the illustration asset alone.
```

## Poprzedni zestaw ilustracji

Poniższe sekcje dokumentują poprzednie wersje plików i ich prompty.

### Pusty katalog filtrów

`filters-empty.webp` jest dekoracyjną ilustracją pustego katalogu i zarządzania
filtrami. Katalog pokazuje ją również przy braku wyników wyszukiwania. Ma rozmiar 720 × 540 px,
przezroczystość RGBA i wyświetla się do szerokości 440px we wspólnym wariancie
`tasks-empty-state--illustrated`. Powstała 18 października 2026 przez wbudowane
narzędzie imagegen z `spaces-empty.webp` jako referencją stylu. PNG zmniejszono
i zapisano jako WebP (quality=90, method=6), zachowując kanał alfa.

Prompt użyty do wygenerowania:

```text
Use case: stylized-concept.
Asset type: decorative empty-state illustration for the saved-filter directory and filter management page of a Polish productivity app, displayed at 440px wide.
Input image: spaces-empty.webp is a STYLE REFERENCE only. Create a companion illustration in the same premium soft 3D matte clay style, gently rounded forms, calm cheerful pastel colors and soft studio lighting.
Primary request: a beautiful multicolored picture for an empty saved-filters page, inviting the user to create their first filter.
Subject: one friendly lavender and violet filtering funnel hovering above two small warm ivory saved-search cards with rounded corners. A few coral, mint, sky-blue and warm yellow rounded chips float above the funnel; one neatly selected mint chip appears below its opening. The cards have only simple raised pastel bars and dots, no text. A small sky-blue magnifying glass rests beside the cards. Clear recognizable filtering motif with restrained details.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape 4:3 proportions, all objects completely visible with generous transparent margins, strong clean silhouettes readable at 440px.
Materials and lighting: tactile matte clay and soft paper surfaces, rounded beveled edges, subtle ambient contact shadows, refined polished render.
Color palette: lavender and violet, sky blue, mint green, coral pink and warm yellow, matching the reference illustration.
Background: genuinely transparent alpha, including surrounding margins.
Constraints: illustration alone; no words, letters, numbers, logos, people, screenshot, entire website layout, visible checkerboard, opaque backdrop or border.
```

### Puste pulpity

`dashboard-empty.webp` jest dekoracyjną ilustracją wyświetlaną
na pulpitach bez gadżetów oraz w pustych stanach katalogu i zarządzania pulpitami.
Ma rozmiar 1448 × 1086 px i przezroczystość RGBA. Przegląd pulpitu wyświetla ją
do szerokości 440px, tak samo katalog i zarządzanie.
Powstała 6 października 2026 przez wbudowane narzędzie imagegen,
a PNG przekonwertowano na WebP z zachowaniem kanału alfa (quality=90).

#### Prompt użyty do wygenerowania

```text
Use case: stylized-concept.
Asset type: a polished colorful empty-dashboard illustration for the center of a Polish productivity app, displayed at about 320px wide.
Primary request: a beautiful multicolored picture communicating that the dashboard is empty and ready for its first widgets.
Subject: a friendly floating blank dashboard panel with a subtle header and three pale empty inset widget slots, surrounded by a few small floating colorful widget tiles. The main panel must clearly feel empty, clean and ready to be filled.
Style/medium: premium soft 3D illustration, tactile matte clay and paper surfaces, gently rounded forms, crisp silhouettes, delicate ambient shadows, refined and cheerful.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape aspect ratio approximately 4:3, all objects fully visible with generous clear margin.
Color palette: violet and lavender as the main accent to harmonize with the existing purple interface, with tasteful coral, warm yellow, mint and sky blue details. Colorful but calm.
Background: genuinely transparent alpha background, including surrounding margins; no colored backdrop or visible checkerboard.
Constraints: no text, no letters, no numbers, no logos, no people, no screenshot, no entire website layout. The illustration alone. Preserve transparent background.
```

### Puste kolumny gadżetów

`gadget-column-empty.webp` jest dekoracyjną ilustracją pustej kolumny edytora.
Ma rozmiar 720 × 540 px, przezroczystość RGBA i wyświetla się do szerokości 240px.
Powstała 7 października 2026 przez wbudowane narzędzie imagegen z
`dashboard-empty.webp` jako referencją stylu. PNG zmniejszono i zapisano jako
WebP (quality=90, method=6), zachowując kanał alfa.

Prompt użyty do wygenerowania:

```text
Use case: stylized-concept.
Asset type: a compact decorative illustration for the empty gadget columns of a Polish productivity dashboard editor, displayed at 200px wide.
Input image: the attached dashboard-empty illustration is a STYLE REFERENCE. Create a new companion asset, keep the same premium soft 3D clay finish, rounded forms, gentle lighting and cheerful pastel colors.
Primary request: a beautiful multicolored illustration inviting the user to add or drag a widget into an empty column.
Subject: a small floating ivory and lavender widget tray with one clearly empty inset slot, a coral rounded statistics tile hovering just above it ready to be placed, and two small mint and sky-blue widget tiles beside the tray. A small warm yellow sparkle gives a welcoming detail.
Composition: one compact centered balanced composition, slight three-quarter perspective, landscape 4:3 proportions, all elements fully visible with generous transparent margin. Bold clean silhouettes that read well at small sizes.
Color palette: lavender and violet, coral pink, mint green, sky blue and warm yellow, matching the reference illustration.
Materials and lighting: tactile matte clay, soft rounded edges, subtle ambient contact shadows, refined high quality 3D render.
Background: genuinely transparent alpha background, including all surrounding margins.
Constraints: illustration only; no text, no letters, no numbers, no logos, no people, no screenshot, no entire website layout, no visible checkerboard.
```

### Pusty katalog przestrzeni

`spaces-empty.webp` jest dekoracyjną ilustracją pustego katalogu i zarządzania
przestrzeniami. Ma rozmiar 720 × 540 px, przezroczystość RGBA i wyświetla się
maksymalnie w szerokości 440px. Powstała 7 października 2026 przez wbudowane
narzędzie imagegen z `dashboard-empty.webp` jako referencją stylu. PNG zmniejszono
i zapisano jako WebP (quality=90, method=6), zachowując kanał alfa.

Prompt użyty do wygenerowania:

```text
Use case: stylized-concept.
Asset type: decorative empty-state illustration for the Spaces directory of a Polish teamwork and task-management app, displayed at 320px wide.
Input image: dashboard-empty.webp is a STYLE REFERENCE. Make a new companion illustration for Spaces using the same premium soft 3D clay finish, soft rounded forms, cheerful pastel colors and gentle studio lighting.
Primary request: a beautiful multicolored picture showing a workspace ready for a team's first project.
Subject: three floating overlapping rounded project panels arranged like a small stack of layers. The rear panel is lavender, the middle panel is sky blue, and the front panel is warm ivory with three simple tiny blank task cards in mint, coral pink and warm yellow. A small lavender plus tile and a few restrained colored spheres suggest creating a new space. Clear simple shapes, no text.
Composition: compact balanced centered composition with slight three-quarter perspective, landscape 4:3 proportions, clean strong silhouettes that read well at small display sizes, every object fully visible with generous transparent margins.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, subtle ambient shadows, crisp polished 3D illustration.
Color palette: lavender and violet, sky blue, mint green, coral pink and warm yellow, harmonious with the reference.
Background: genuinely transparent alpha background, including the surrounding margins.
Constraints: the illustration alone; no text, letters, numbers, logos, people, screenshots, entire website layouts, visible checkerboards or opaque background.
```

### Puste zakładki „Dla ciebie”

`for-you-tasks-empty.webp` jest dekoracyjną ilustracją pustej zakładki
„Polecane”, także przy braku wyników filtrowania. Ma rozmiar 720 × 540 px,
przezroczystość RGBA i wyświetla się maksymalnie w szerokości 440px.
Powstała 8 października 2026 przez wbudowane narzędzie imagegen z
`spaces-empty.webp` jako referencją stylu. PNG zmniejszono i zapisano jako
WebP (quality=90, method=6), zachowując kanał alfa. Puste rekomendowane
przestrzenie korzystają z istniejącego `spaces-empty.webp`, również do 440px.

Prompt użyty do wygenerowania:

```text
Use case: stylized-concept.
Asset type: decorative empty-state illustration for the personal task overview of a Polish teamwork app, displayed at about 240px wide.
Input image: spaces-empty.webp is a STYLE REFERENCE only. Create a companion task illustration with the same premium soft 3D matte clay finish, gently rounded forms, cheerful pastel colors and studio lighting.
Primary request: a beautiful multicolored illustration for an empty task list and the reassuring state that the user is up to date.
Subject: a floating warm ivory task clipboard with lavender rounded edges and a sky-blue clip at the top, three simple blank list rows with small mint, coral pink and yellow checkbox tiles; a prominent mint green circular badge with a white checkmark in front of the lower right of the clipboard, and two restrained floating colored spheres or a small yellow sparkle. No words or letters; only abstract blank task rows and the checkmark.
Composition: one compact centered balanced composition, slight three-quarter perspective, landscape 4:3 proportions, clean bold silhouettes readable at small size, all objects fully visible with generous transparent margins.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, delicate ambient shadows, polished and calm.
Color palette: lavender, violet, sky blue, mint green, coral pink and warm yellow, matching the reference.
Background: truly transparent alpha background, including surrounding margins.
Constraints: illustration alone; no text, letters, numbers, logos, people, screenshots, website layout, checkerboard or opaque backdrop.
```


### Osobne ilustracje zakładek „Dla ciebie”

Każda zakładka wybiera własny obrazek przez `EMPTY_ILLUSTRATIONS` w
`dashboard/for_you.py`, także przy braku wyników filtrowania.
„Polecane” korzysta z opisanego powyżej `for-you-tasks-empty.webp`.
Pozostałe cztery ilustracje powstały 8 października 2026 przez wbudowane
narzędzie imagegen, z `for-you-tasks-empty.webp` jako referencją stylu.
Każdą wygenerowano osobno; PNG zmniejszono do 720 × 540 px i zapisano
jako WebP (quality=90, method=6) z zachowaniem kanału alfa RGBA.
Wspólny wariant UI wyświetla je maksymalnie w szerokości 440px.

| Zakładka | Plik | Motyw |
| --- | --- | --- |
| Przypisane do mnie | `for-you-assigned-empty.webp` | Karty zadań i niebieski symbol osoby |
| Ulubione | `for-you-starred-empty.webp` | Fioletowy folder i żółta gwiazdka |
| Ostatnia praca | `for-you-worked-empty.webp` | Zegar, notatka i ołówek |
| Ostatnio oglądane | `for-you-viewed-empty.webp` | Dokumenty i zielony symbol oka |

#### Prompt: Przypisane do mnie

```text
Use case: stylized-concept.
Asset type: a decorative empty-state illustration for one tab in the personal overview of a Polish task-management app, displayed at 240px wide.
Input image: for-you-tasks-empty.webp is a STYLE REFERENCE only. Create a new companion with a DISTINCT subject; match the exact premium soft 3D matte clay finish, rounded forms and cheerful pastel palette.
Primary request: a colorful illustration meaning tasks assigned personally to the viewer.
Subject: two floating warm ivory and lavender task cards with abstract blank horizontal rows, beside a prominent round sky-blue badge containing a simple raised white person silhouette (one rounded head and shoulders). A mint small task tile and a coral sphere complete the composition. The person badge is the dominant distinctive motif. No clipboard, no checkmark.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape 4:3 proportions, all objects fully visible with generous transparent margins. Strong simple silhouettes readable at small display size.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, subtle ambient shadows, polished gentle studio lighting.
Color palette: lavender, violet, sky blue, mint green, coral pink and warm yellow, harmonious with the reference.
Background: truly transparent alpha background, including all surrounding margins.
Constraints: illustration alone; no words, letters, numbers, logos, real people, photographs, screenshots, UI layouts, checkerboard or opaque background. Do not copy the reference clipboard or its green checkmark badge.
```

#### Prompt: Ulubione

```text
Use case: stylized-concept.
Asset type: a decorative empty-state illustration for one tab in the personal overview of a Polish task-management app, displayed at 240px wide.
Input image: for-you-tasks-empty.webp is a STYLE REFERENCE only. Create a new companion with a DISTINCT subject; match the exact premium soft 3D matte clay finish, rounded forms and cheerful pastel palette.
Primary request: a colorful illustration meaning personal favorites ready to collect.
Subject: a large warm yellow five-point star hovering above an open lavender and ivory folder, with a small coral bookmark tab and mint and sky-blue abstract blank cards peeking from the folder. A few restrained small spheres. The large golden star is the dominant distinctive motif. No person badge, no clipboard, no checkmark.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape 4:3 proportions, all objects fully visible with generous transparent margins. Strong simple silhouettes readable at small display size.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, subtle ambient shadows, polished gentle studio lighting.
Color palette: lavender, violet, sky blue, mint green, coral pink and warm yellow, harmonious with the reference.
Background: truly transparent alpha background, including all surrounding margins.
Constraints: illustration alone; no words, letters, numbers, logos, real people, photographs, screenshots, UI layouts, checkerboard or opaque background. Do not copy the reference clipboard or its green checkmark badge.
```

#### Prompt: Ostatnia praca

```text
Use case: stylized-concept.
Asset type: a decorative empty-state illustration for one tab in the personal overview of a Polish task-management app, displayed at 240px wide.
Input image: for-you-tasks-empty.webp is a STYLE REFERENCE only. Create a new companion with a DISTINCT subject; match the exact premium soft 3D matte clay finish, rounded forms and cheerful pastel palette.
Primary request: a colorful illustration meaning recent personal work and activity history.
Subject: a prominent round lavender and sky-blue clock face with simple white hands and no numerals, next to a floating warm ivory task note with coral and mint abstract horizontal rows and a coral pencil laid diagonally beside it. A small warm yellow sphere completes the composition. The clock and pencil are the dominant distinctive motif. No person badge, no clipboard, no checkmark.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape 4:3 proportions, all objects fully visible with generous transparent margins. Strong simple silhouettes readable at small display size.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, subtle ambient shadows, polished gentle studio lighting.
Color palette: lavender, violet, sky blue, mint green, coral pink and warm yellow, harmonious with the reference.
Background: truly transparent alpha background, including all surrounding margins.
Constraints: illustration alone; no words, letters, numbers, logos, real people, photographs, screenshots, UI layouts, checkerboard or opaque background. Do not copy the reference clipboard or its green checkmark badge.
```

#### Prompt: Ostatnio oglądane

```text
Use case: stylized-concept.
Asset type: a decorative empty-state illustration for one tab in the personal overview of a Polish task-management app, displayed at 240px wide.
Input image: for-you-tasks-empty.webp is a STYLE REFERENCE only. Create a new companion with a DISTINCT subject; match the exact premium soft 3D matte clay finish, rounded forms and cheerful pastel palette.
Primary request: a colorful illustration meaning recently viewed pages and returning to previously opened items.
Subject: two overlapping floating rounded warm ivory and sky-blue document panels with lavender abstract blank rows, beside a prominent mint circular badge containing a raised white eye silhouette with a lavender iris. A small coral bookmark tab and warm yellow sphere give gentle details. The eye badge is the dominant distinctive motif. No clock, no clipboard, no checkmark, no magnifying glass.
Composition: one compact balanced centered composition, slight three-quarter perspective, landscape 4:3 proportions, all objects fully visible with generous transparent margins. Strong simple silhouettes readable at small display size.
Materials and lighting: tactile matte clay and soft paper surfaces, gently beveled edges, subtle ambient shadows, polished gentle studio lighting.
Color palette: lavender, violet, sky blue, mint green, coral pink and warm yellow, harmonious with the reference.
Background: truly transparent alpha background, including all surrounding margins.
Constraints: illustration alone; no words, letters, numbers, logos, real people, photographs, screenshots, UI layouts, checkerboard or opaque background. Do not copy the reference clipboard or its green checkmark badge.
```
