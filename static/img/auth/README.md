# Tapeta ekranów kont, baner profilu i wcześniejsze warianty

## Marathon V1

Tło ekranów kont to [portret](../marathon/portret.webp) z makiety Ancore V1.
[Znak](../marathon/znak-limonka.svg), [napis](../marathon/napis-bialy.svg)
i [logo](../marathon/ancore-na-ciemnym.svg) są wektorowe.
[Stacja](../marathon/stacja.webp) jest tłem Pulpitu. Przestrzenie i profile
używają [osobnych panoram](../banners/README.md). [Słuchawki](../marathon/audio.webp)
to poprzednie tło nagłówków Przestrzeni.

## Poprzednie tło ekranów kont Hallmark Refract

`refract-water.webp` jest klatką z dawnej animacji tła wody.
Pochodzenie i licencję opisuje
[Hallmark Refract](../../vendor/hallmark-refract/README.md).

## Poprzednie tło kont i baner Material Design 3

`material-account-background.webp` (720 × 826 px) to poprzednia tapeta
kont, nad którą animacja Refract była wyświetlana półprzezroczyście.

`material-profile-banner.webp` (1600 × 400 px) to wcześniejszy baner profilu.
Jego proporcje odpowiadają kadrowi profilu. Obie grafiki powstały we
wbudowanym ImageGen i zostały dopasowane oraz zapisane jako WebP.

Prompt tła kont

> Use case: stylized-concept. A tall almost-square decorative background behind the glass login form in a Polish productivity app, inspired by Material Design 3. Compose three large overlapping rounded geometric panels that form broad gentle diagonal sweeps, with one large partial round shape and one broad pill-like band behind. Broad matte planes, restrained soft contact shadow only where planes overlap, calm smooth high-key light. Icy blue, slightly turquoise pale blue, sky blue, plus a small touch of medium cobalt in a corner. Forms span the whole image naturally across desktop and phone crops. Keep the central region low contrast and very pale blue so dark text on a high-opacity frosted white panel above is consistently legible. Fill the image edge to edge, portrait 720:826 composition. Background artwork only, fully opaque, no text, logo, lettering, icons, UI screen, border, pattern or texture.

Prompt domyślnego banera

> Use case: stylized-concept. An original decorative default user profile banner for Ancore, a Polish productivity web app. Extremely wide 4:1 horizontal composition purpose-built for profile cover; keep the most interesting sweeping layers in the central horizontal 45 percent of image height, across the full width, so it remains strong if cropped to 4:1. Material Design 3 inspired: a few large overlapping smoothly rounded geometric paper planes and partial arcs, matte color surfaces and just a faint natural shadow where they overlap. Luminous icy blue and sky blue with medium powder-blue depth, a subdued soft periwinkle highlight near the right third. Keep the left and lower-left softly blue with a quiet area for a separate avatar. No photorealism, texture, waves of satin, typography, logos, people, literal interface, watermarks or border. Fully opaque full bleed. Wide panoramic abstract graphic.

## Poprzednia tapeta ekranów kont

`wallpaper-red-black-white.png` to wcześniejszy wariant tapety ekranów kont.
Zachowuje abstrakcyjne fałdy z przewagą bieli, czerwonymi wstęgami i czarnymi
akcentami. Wariant utworzono wbudowanym Image Gen na podstawie
`wallpaper-fluent-bloom-light-4k.webp`. Zachowano natywny wynik PNG
o wymiarach 1672 × 941 pikseli.

Prompt użyty we wbudowanym Image Gen:

> Use case: style-transfer. Asset type: full-screen wallpaper behind a light productivity application. Edit target: the referenced existing abstract folded-satin bloom wallpaper. Preserve its sculptural flowing folds, soft 3D material, broad elegant curves, wide 16:9 composition and overall placement. Change the color palette only to WHITE, RED and BLACK, with white and pearl-gray dominant, a few confident saturated Ancore red (#df2b2b) ribbons, and restrained deep charcoal/black folds and shadows. Remove every blue, violet, lavender and pink hue. Keep the upper 15% of the entire image light white or pale gray and visually quiet so dark toolbar icons remain legible on desktop and mobile; concentrate red and black sculptural folds lower down and along the left/middle. Bright diffuse studio lighting, refined matte satin finish, no harsh glare. Output a clean full-bleed landscape wallpaper, ideally 3840x2160 if supported. No text, no logos, no letters, no UI, no border or watermark. Opaque background.

## Poprzedni domyślny baner profilu i tapeta: jasne fałdy

`wallpaper-fluent-bloom-light-4k.webp` służył jako wcześniejsza tapeta kont,
a potem jako domyślny baner profilu użytkownika.

To autorska, abstrakcyjna kompozycja błękitno-lawendowych fałd inspirowana
tapetami Windows 11. Nie zawiera logo, tekstu ani elementów interfejsu.
Baner profilu kadruje obraz przez `object-fit: cover` w proporcjach 4:1;
logo i formularze pozostają osobnymi elementami HTML/React.

Grafikę wygenerowano wbudowanym Image Gen. Źródło ma 1672 × 941 pikseli;
eksport WebP ma dokładnie **3840 × 2160 pikseli**, 2 642 594 bajty
i bezstratne kodowanie. Użyto powiększenia Lanczos3 z minimalnym dopasowaniem
do 16:9. To plik o wymiarach 4K, a nie natywna generacja szczegółów w 4K.

Historyczny prompt użyty we wbudowanym Image Gen, opisujący pierwotne
przeznaczenie obrazu jako tapety:

> Use case: stylized-concept. Asset type: full-screen desktop wallpaper for Ancore, shared by a
> light login screen and translucent application navigation. Primary request: an original elegant
> abstract wallpaper inspired by the soft sculptural bloom and folded ribbons of Windows 11 desktop
> backgrounds. Create a completely new composition of broad flowing folded translucent satin /
> frosted glass sheets, curling organically into a graceful sculptural bloom on the left and center,
> with generous calm negative space on the right for a login form. The folds must read as a refined
> dimensional abstract material, with smooth continuous ridges, softly lit overlapping layers, no
> landscape or dunes. Color palette: luminous icy blue, periwinkle, soft cobalt, lavender and a
> restrained purple center, fading into a very light pearl blue background. Keep the overall image
> bright and airy, with rich enough blue-violet fold definition to remain beautiful through a white
> frosted glass overlay. Soft diffuse daylight, subtle ambient shadows and reflections, polished
> premium operating-system wallpaper quality, no harsh glare or neon. Keep the upper-left region
> light enough for a dark gray wordmark. Composition must work as a full-bleed 16:9 landscape
> wallpaper at 3840 x 2160 UHD; request that exact size when available. No text, no letters, no
> logos, no Windows symbol, no interface, no border, no watermark.

## Poprzednie warianty: wydmy

`wallpaper-violet-dunes-light-4k.webp` zachowuje poprzednią jasną tapetę
w perłowej bieli, chłodnej szarości i bladej lawendzie.
`wallpaper-violet-dunes-4k.webp` to wcześniejsza ciemna wersja.
Oba warianty powstały przez edycję we wbudowanym Image Gen, który zwrócił
obrazy 1672 × 941 pikseli. Eksporty 3840 × 2160 przygotowano przez
powiększenie filtrem Lanczos3 i bezstratne kodowanie WebP.
Są to pliki o wymiarach 4K, a nie natywna generacja szczegółów w 4K.

Prompt jasnego wariantu użyty we wbudowanym Image Gen:

> Edit target: supplied Ancore dark purple dunes wallpaper. Create its LIGHT
> MODE counterpart. Preserve the same dune contours, arrangement of low
> sweeping horizontal layered waves, delicate fine matte texture, calm negative
> space in the upper half, and exact wide 16:9 composition. Change only the
> lighting and palette: high-key pearl white, very light cool gray and pale
> lavender, with restrained soft violet shadows on the dune slopes. The whole
> wallpaper must be bright and airy, including the top and right side; no
> midnight navy, black or dark purple regions. Keep enough subtle lavender
> shape definition to remain an elegant wallpaper behind a white login form
> panel. Quiet studio daylight, smooth tonal transitions, no glare or glowing
> neon edges. No text, logos, UI, stars or extra objects. Output at 3840 x 2160
> UHD 4K if available. This is the same scene in daylight, not a new scene.

Prompt wcześniejszej ciemnej wersji:

> Edit target: the supplied violet/navy dunes wallpaper. Change ONLY output
> resolution and fine detail. Deliver a true UHD 4K image at EXACTLY 3840 pixels
> wide by 2160 pixels tall (16:9), not a small preview. Regenerate the fine matte
> surface texture and delicate lavender rim lighting at 4K detail. Preserve the
> same dune contours, the same low horizontal layered waves across the lower
> left, midnight navy upper negative space, rich aubergine/lavender palette,
> dark quiet right side for the login panel, and the original calm lighting.
> Accommodate the wider 16:9 aspect by extending the scene naturally at the
> sides; do not crop away the important dunes or add new objects. No interface,
> no text, no logo, no stars, no watermark. Required final raster dimensions:
> 3840 x 2160 pixels, full image at UHD 4K resolution.
