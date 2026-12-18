# Banery Ancore · Marathon V1

Wbudowane narzędzie ImageGen wygenerowało 95 osobnych panoram w formacie PNG
o wymiarach 2172 × 724 px. W aplikacji używamy WebP z jakością 89.
Banery zachowują własne kolory i [kadr z edytora](../../../docs/UI.md#banery-marathon-v1).
Workspace, Przestrzenie i Pulpity używają proporcji 80:11 (1600 × 220 px), a profil 4:1.
W nagłówkach tekst ma cień, a przyciski mają własne tło.

Workspace, Przestrzenie i Pulpity mają wspólną galerię 50 banerów. Obejmuje ona sześć grafik
szablonów, [stację](../marathon/stacja.webp), pięć pierwszych obrazów profilu
oraz [38 dodatkowych panoram](HEADERS.md). Stacja jest domyślnym banerem Workspace i Pulpitu.
[Lista grafik](../../../backend/core/banners.py) łączy klucze z nazwami i ścieżkami.

## Przestrzenie

Klucz szablonu określa domyślny plik. Rozmiar to 1536 × 512 px.
Domyślny kadr jest wyśrodkowany. Przy zmianie rozmiaru okna pozostaje widoczny cały wybrany kadr.

| Szablon | Motyw | Plik |
| --- | --- | --- |
| Kanban | Terminal transportowy | [kanban.webp](kanban.webp) |
| Scrum | Pierścień orbitalny | [scrum.webp](scrum.webp) |
| Zarządzanie zadaniami | Stacja przekaźnikowa | [tasks.webp](tasks.webp) |
| Marketing | Żagle na wietrze | [marketing.webp](marketing.webp) |
| Rekrutacja | Załoga stacji | [recruitment.webp](recruitment.webp) |
| Obsługa zgłoszeń | Impuls sygnałowy | [service.webp](service.webp) |

## Profile

W oknie „Zmień baner” dostępnych jest 50 panoram. Cztery pierwsze pozycje
to Przypływ, Echo, Szczyt i Orbita. [Pozostałe 46 motywów](PROFILE.md)
jest dostępnych wyłącznie w profilu. O ich kolejności i nazwach decyduje
[`PROFILE_BANNER_PRESETS`](../../../backend/accounts/forms.py).
Domyślne Zaćmienie można przywrócić przez „Usuń” i „Zapisz”.

Aby odtworzyć eksport, wytnij z PNG pas o wymiarach 2172 × 543 px od podanej
w tabeli wysokości i zmniejsz go do 1600 × 400 px.

| Baner | Początek kadru od góry | Plik |
| --- | --- | --- |
| Zaćmienie | 10 px | [profile-eclipse.webp](profile-eclipse.webp) |
| Przypływ | 136 px | [profile-tide.webp](profile-tide.webp) |
| Echo | 72 px | [profile-echo.webp](profile-echo.webp) |
| Szczyt | 79 px | [profile-summit.webp](profile-summit.webp) |
| Orbita | 88 px | [profile-orbit.webp](profile-orbit.webp) |

## Prompty źródłowe

Połącz wspólny początek, wytyczne dla danego zestawu i opis jednej sceny.

### Wspólny początek

```text
Use case: stylized-concept. A single professional FULL BLEED ultra-widescreen cinematic banner for the Ancore design system. Original key art inspired by the striking bold 2020s Marathon sci-fi aesthetic. Create an entirely original world. No copied assets, logos or game characters. Image only, no typography, no interface, no lettering or numerals, no watermark, no frame, no collage. Render the WIDEST panoramic horizontal landscape canvas available with 3:1 aspect or wider. No black bars. CRUCIAL full-width horizontal composition for a very shallow 4:1 panorama crop. All storytelling and the focal point run through the middle horizontal third of the frame. Nothing important high or low. The sky and ground are expendable.
Art direction: high-concept graphic industrial science fiction. Epic, tangible photoreal materials with bold Swiss poster color blocking. Matte off-white ceramic panels with dark seams, black carbon polymer, one LARGE weaponless industrial form with fluorescent safety paint, dark stencil-like stripes and large geometric areas of pure saturated color. Monumental silhouettes and minimal clutter, tactile brutalist geometry, lush atmospheric depth, hard directional rim light and stark graphic contrast. Artfully weathered, cinematic AAA environment design, restrained fine film grain. No fantasy, no medieval setting, no lens flares or bloom, no generic neon cyberpunk city, no games UI, no lettering even on machinery.
```

### Kadry Przestrzeni

```text
This art will sit behind a titlebar. The left 35 percent is quiet and dark negative space with subdued detail for overlay. Stage the hero subject around 60% from the left, its signature feature precisely at the vertical midpoint. Let the far right fall into deep shadow. Readable iconic composition even as a tiny thumbnail.
```

#### kanban

```text
FREIGHT LINE. In a cavernous automated cargo terminal on an alien colony, one striking acid chartreuse yellow green and ivory modular cargo pod hurtles to the right, magnetically suspended on a track. Close-up side-on, a vivid lime rectangular long pod stretches across the horizontal midline, large black diagonal stripes and rugged industrial door panels. In the background rows of smaller white freight modules, dark gantries and streaks of lateral motion blur. One tiny vermilion signal, incredible sense of kinetic sideways motion. No humans.
```

#### scrum

```text
ORBITAL LOOP. A single giant toroidal space station almost edge-on, a huge wide ellipse of off-white ceramic armor, searing orange-vermilion painted segment and black internal spokes, clear hole through its center. Entire central part of the tilted ring lies across the horizontal midline, centered at x60%. Tiny trail of another satellite. Backed by the arcing ice blue and white horizon of a turbulent planet and immense dark orbital sky. Hard solar rim light, frozen vacuum, black foreground left.
```

#### tasks

```text
RELAY RIDGE. A cluster of giant bone-white future parabolic satellite dishes with vibrant chartreuse mounts, jutting up from jagged black basalt at the far edge of a remote alpine outpost. Large dish head in the horizontal center-right, seen from side on against a striking acid-yellow chartreuse haze. Fine cables disappear into distance, a lone orange windsock, distant silhouettes of mountain peaks. Dark black left framing cliff. Sparse, cinematic and singular.
```

#### marketing

```text
PRISM. Dramatic sculptural close-up of several immense flowing folded sheets of textured ultralight industrial fabric billowing like overlapping sails across the frame on an alien plain. Huge saturated vermilion-red, stark ivory and a sliver of ultramarine fabric with broad black racing stripes pulled taut on slender titanium spars. Kinetic diagonal folds running horizontally. A distant hazy black mountain range and muted gray sky through gaps. No text or emblems.
```

#### recruitment

```text
ARRIVAL. At the observation window of an advanced orbital station, a small crew of THREE original synthetic EVA surveyors in thick high-fashion expedition shell suits, shoulder-up close shot from behind, facing a gigantic icy white sun in a misty electric cobalt blue sky. Group them around x60% of the frame. Central one is bright ivory helmet with a thick black horizontal visor and a small acidic lime insert, the flanking two are graphite with orange detail. Helmets all at vertical midpoint, three distinct scales. Charcoal framing silhouette left. Faraway white colony towers in blue mist. No uncovered faces, no weapons.
```

#### service

```text
SIGNAL. Close-up of a single industrial orbital relay array built from a sequence of nested circular glowing orange red signal hoops, thick pale ceramic structural ribs clamped around dark carbon metal machinery seen in oblique perspective, diminishing into deep black mist toward the left like a horizontal wave train. Each hoop crisp, hot orange edges and shadowy centers. Dramatically lit by one thin red light pulse passing horizontally through all ring centers exactly at mid-height. Graphite near black background. Huge simple sculptural forms.
```

### Kadry profilu

```text
This is a wide cinematic art print used as a personal profile banner, visible in an extreme 4:1 horizontal panoramic crop. Keep a single dynamic focus around 52-57% horizontally DIRECTLY on the mid-height line, give the image an evocative artful composition across the whole width, quieter space at bottom left and bottom right for overlays. Bold color. No characters from any existing IP or recognizable people.
```

#### profile-eclipse

```text
ECLIPSE. A breathtaking near-future expedition at the edge of a black volcanic ridge. Rear three-quarter view of ONE iconic original synthetic explorer, close on the upper shoulders and distinctive matte ivory helmet at x56%, strong black glass horizontal visor turned to face LEFT, black flexible neck gaskets, vivid vermilion insert, industrial panel joins. The crisp helmet silhouette rises out of black foreground into a gorgeous analog acid-chartreuse green dusty sky. In the distance on the left at x29% a huge perfectly round pitch-black eclipsed moon in the lime sky, a sliver of glow, receding serrated black mesas. Just a few dark wires in negative space. Poster quality, captivating, iconic eerie alien wilderness. No UI, no lettering whatsoever.
```

#### profile-tide

```text
BLUE TIDE. A mesmerizing alien ocean breaking on obsidian beach, a row of colossal industrial offshore habitat pylons on the right falling away into mist, off-white concrete megastructure with single orange vertical paint marking. Vivid saturated international Klein blue daylight sky punctuated by enormous white clouds over the far right. Foamy aquamarine storm waves. One vivid ORANGE triangular expedition sail dwarfed by this landscape in the center. Ultra wide horizon at exactly center height. Dramatic cobalt and orange high contrast sci-fi photography. Make it poetic, panoramic, sparse.
```

#### profile-echo

```text
RED ECHO. Extreme close up profile of a sleek synthetic android head leaning forwards facing to the right, like a biomechanical sprinter at the beginning of a race, located at x48%. Head is a faceless sculpture in matte carbon-black layered plates, with ivory ceramic cheek panels, one piercing thin vermilion optical slit and a single circular silver sensor on the temple directly on the vertical center line. Dramatic featureless vivid orange-red studio background, ghosting horizontal black motion streaks pulling out along the left edge from back of head. Pure graphic beauty. No flesh. No human face. Side-on conceptual editorial studio photography. Bold maximalist design, limited red black silver color palette.
```

#### profile-summit

```text
WHITE SUMMIT. Snow and ash blow sideways over a stark landscape of huge pale mountains with craggy black rock, ridges fading into a white fog. Single bright neon chartreuse square scientific habitat with vermilion pylons and dark observation slits cantilevered out over the cliff edge in the middle distance at x56%, with fine cable lines stretching horizontally into the emptiness. The lime signal of that lone habitat is all the color in a monochrome landscape. Vast cinematic scale, calm high-key white sky, dramatic photographic black foreground. No people.
```

#### profile-orbit

```text
VIOLET TRANSIT. A stark pale gas giant and its fine diagonal rings looming across the frame, striped lilac violet and dark plum atmosphere in deep space, backlit ice-white edge on the left. A sleek single manta-shaped industrial science vessel in pearl white with two vivid neon lime panels and a short blue ion drive contrail flies towards the right across the foreground. Ship is fully inside the central horizontal band, large and legible, centered near x56%. Tiny stars. Striking negative space, vivid violet and midnight black, large defined forms, realistic cinematic space photography.
```
