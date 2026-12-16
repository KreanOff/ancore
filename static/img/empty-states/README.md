# Ilustracje pustych stanów

## Marathon V1

Zestaw zawiera 15 autorskich ilustracji przedmiotów i obiektów w stylistyce
industrialnego science fiction. Motyw łączy jasną ceramikę, grafit, limonkowe
panele oraz pomarańczowe detale. Pliki WebP zachowują przezroczystość
i proporcje 4:3. Większość ma 720 × 540 px, `drives-empty.webp` ma
880 × 660 px, a `dashboard-empty.webp` ma 1448 × 1086 px.

[EmptyState](../../../frontend/app/src/shared/EmptyState.tsx) i szablony Django
korzystają z dekoracyjnych obrazów z pustym `alt` lub z tła elementu
`aria-hidden`. Opisy i tytuły pozostają w HTML. Nie nakładaj filtrów
kolorystycznych na te grafiki. Zdjęcia użytkowników są obsługiwane osobno.

[Style komponentu](../../css/components/tasks.css) wyznaczają maksymalną
szerokość 310 px, a [motyw](../../css/theme/marathon.css) ogranicza ją do
230 px na telefonie. Dwa puste panele na stronie „Dla ciebie” współdzielą
przewijany obszar. Ich obrazy uwzględniają wysokość ekranu.
Przestrzenie pokazują stację orbitalną, a każda z pięciu zakładek ma
oddzielną ilustrację. Zawartość Dysku i Dokumenty pokazują teczkę,
a lista Dysków korzysta z ilustracji nośników. Plik `gadget-column-empty.webp` pozostaje w danych
API Pulpitów jako `column_illustration`. Bieżące widoki go nie wyświetlają.

## Prompty ilustracji Marathon V1

Każdy z piętnastu obrazów wygenerowano osobno we wbudowanym ImageGen
z przezroczystym tłem. Do wspólnego promptu po `Subject:` dołączono
opis odpowiedniego pliku.

```text
Use case: stylized-concept. A single spectacular original 3D collectible object as an empty-state illustration in the Ancore app. Inspired by Marathon (Bungie's bold contemporary graphic sci-fi art direction): futuristic orbital industrial design meets stark Swiss print graphics. Design from scratch, no copied assets, logos or game characters.
Art direct as an ultra-premium physical prop photographed for a design magazine: big bold readable silhouette at 180px, sharp chunky geometric cutouts, off-white ceramic and matte near-black carbon polymer, one LARGE acid chartreuse #c0fc16 painted panel, exactly one tiny signal vermilion accent, thin black diagonal caution stripes, a few precision fasteners, thin graphic registration lines, slight edge wear, tactile microtexture. Modern functional and striking, restrained detailing. Hard key from top left, soft white edge light on dark edges, beautiful black occlusion between parts. No bloom, NO text or letters, no readable numbers, no brand. Absolutely no pastel clay app icons, cartoon, emoji or stock iconography. Isolated floating object in a dynamic 3/4 product view looking slightly down. One coherent object assembly, centered in landscape 4:3 canvas, all parts completely within frame, balanced padding for clean cutout. Fill about 84% of canvas width. True transparent background (alpha), no scene, no scenery, no horizon, no ground or drop shadow, standalone asset for use on charcoal.
Subject:
```

### Przestrzenie · `spaces-empty.webp`

```text
A floating ring-shaped ORBITAL STATION with three asymmetrical inhabited modules, a hollow circular center and a massive white faceted docking arc painted with a wide neon-yellow-green sector. Two architectural fins project toward the upper right, black trusses below, a slender orbital aerial ending with an orange tip, and a tiny detachable white shuttle approaching the gap. A beautiful recognizable space habitat, tilted back with visible depth and a wide elliptical silhouette. No clipboard, no check mark, no cards.
```

### Zadania · `for-you-tasks-empty.webp`

```text
A rugged mission dispatch terminal built like a thick horizontal rectangular field computer, tilted slightly clockwise, with clipped corners, a cream protective exoskeleton, black hinges and a bright acid chartreuse inset active display dominated by ONE extremely bold black angular checkmark. A small black-and-white perforated data ticket is being printed out of the side slot, one orange square key, a black vent, a few tiny calibration dashes. Exciting physical depth. No clipboard, no pages of text, no writing, no calendar.
```

### Przypisane do mnie · `for-you-assigned-empty.webp`

```text
A sculptural hard-shell astronaut communications helmet, in profile facing right, with a large black smoked mirrored visor, neon lime armored crown, white ear piece with round recessed vent, an orange latch and a small detachable crew ID tag dangling off the lower edge. Unoccupied. One pilot's helmet symbolizing an assigned crew member. No faces or bodies.
```

### Ulubione · `for-you-starred-empty.webp`

```text
A physical five-pointed chartreuse STAR-shaped crew insignia with thick extruded beveled edges, inset aluminum core and a small asymmetric off-white plastic carabiner clip and striped graphite webbing strap attached at its top left point. Bold simple five-point star silhouette is dominant. Not military, no medals or trophy, no folder.
```

### Ostatnia praca · `for-you-worked-empty.webp`

```text
A chunky industrial chrono instrument for a survey expedition. One huge circular black clock face set into a white ceramic asymmetrical hexagonal high-tech flight stopwatch. Big pale lime hands, bold index ticks and a vermilion second hand on its clean dial. Thick neon green outer rim, black rubber side grip and a small orange top pusher. Strong tilted perspective. No numbers. No paper or pencil. IMPORTANT FRAMING: Use a wide shot to show ALL of the item, with a large, clear transparent border surrounding ALL sides including top of the orange crown and the flat bottom. Fit the subject in the central 70 percent of the frame. Nothing should touch the image edges.
```

### Ostatnio oglądane · `for-you-viewed-empty.webp`

```text
A precise optomechanical bionic eye, one giant highly reflective deep graphite camera lens with an acid lime ring reflected in the glass. Iris blades, thick angular white industrial ceramic casing like an abstract eye, black accordion focus collar, orange alignment dot and one tiny lime sensor. Hovering three-quarter view. No organic parts, no human body, no stand.
```

### Czat zadania · `task-comments-empty.webp`

```text
A futuristic audio intercom handset for communication hovering diagonally, compact off-white triangular loudspeaker grille with black circular speaker holes inside a chunky trapezoidal speech bubble-shaped housing with a distinct lime tail. Large high contrast chartreuse waveform signal printed over the grille. Short curled black cord underneath with orange port. Bold graphic silhouette.
```

### Filtry · `filters-empty.webp`

```text
A floating futuristic precision optical sieve. Three visibly separated layers in an exploded view: a broad acid-green perforated square screen with clipped corners on top, a smaller white fine mesh screen in the middle, a chunky dark angular funnel at the bottom with an orange port, all aligned on the same axis. Clearly distinct steps visibly taper inward toward the bottom. Clean dramatic silhouette.
```

### Dyski · `drives-empty.webp`

```text
A stack of two chunky portable high-density data drives, one white, one graphite, in a black U-shaped docking cradle. A large neon yellow-green data cartridge with exposed metallic contacts is half extracted diagonally from the top. Horizontal brushed metal plates, black ventilation slots, orange locking tab, clear sense of weight.
```

### Pulpity · `dashboard-empty.webp`

```text
A modular control deck, wide and wedge-shaped with a faceted white chassis, one big black sloping display showing three bold chartreuse rising bars and a line, attached offset smaller side monitor with an acid green circular progress dial, a couple of oversized graphite knobs, bright orange keycap. A futuristic instrument cluster for a space shuttle. No writing or numbers.
```

### Workspace · `workspaces-empty.webp`

```text
A floating modular headquarters. Three chunky, stacked irregular off-white architectural cuboids on a charcoal industrial platform, with a bold acid-green cantilevered roof and two slim antennas. Deep horizontal dark glass strip windows, exposed angular mechanical chassis, one thin orange pipe. Futuristic brutalist orbital research outpost as one isolated miniature. No landscape, no ground.
```

### Linki do dołączenia · `invite-links-empty.webp`

```text
Two large interlocked mechanical chain links made of angular carabiners with big hollow centers. Front link vivid acid lime, back link off-white and black, black hinged spring closure, small red-orange release button. Orient diagonally from lower left to upper right, both links clearly visible. A new emblem of connection.
```

### Udostępnianie dysku · `drive-invite-links-empty.webp`

```text
A compact heavy horizontal white data storage cartridge with a vivid chartreuse oversized mechanical chain link passing through an integrated loop in its right end. Black metal ribbed chassis, contact strip, one signal orange square release tab. A compact, recognizable drive-sharing symbol. Strong diagonal perspective.
```

### Kolumny gadżetu · `gadget-column-empty.webp`

```text
A trio of large different-height rectangular hardware columns plugged into one slotted white base plate. Three simple stepped geometric industrial towers, the tallest acid-lime, the medium white, the shortest graphite with a bright orange cap. Like a bar chart made out of tactile signal processor modules. Iconic and clear.
```

### Dokumenty i pliki · `documents-empty.webp`

```text
A futuristic hard-shell document folio with a black and white angular cover open in a wide 3/4 view. Three distinct offset stiff off-white data sheets with clipped corners are sliding upwards out of a vivid chartreuse front sleeve, like an unmistakable office folder from a sci-fi research lab. A big graphic black folded-page pictogram stamped on the front, a few black graphic bars on one sheet suggesting lines of a document, orange latch, black spine. Bold easily recognizable geometric silhouette. No letters, no readable text, no writing. Keep clear transparent margins around all sides.
```

<details>
<summary>Archiwum wcześniejszych zestawów i promptów</summary>

## Zestaw Material Design 3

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

</details>
