# Orhan — image list and generation prompts

The site shows drawn placeholders until a real image exists. Save an image with the
exact file name below and it appears automatically after a refresh. Accepted formats:
`.png`, `.jpg`, `.jpeg`, `.webp`.

## How to get accurate bottles

Text-only prompts invent a different bottle each time. In your image tool (Midjourney,
Nano Banana / Gemini, Flux, ChatGPT images), **attach the real product photo as a
reference image** and tell it to keep the bottle unchanged:

> Use the attached photo as the exact product. Keep the bottle shape, black knurled cap,
> black label and all label text unchanged. Only change the background, props and lighting.

Add this style line to the end of every prompt:

> luxury perfume campaign photography, cinematic lighting, shallow depth of field, 85mm lens,
> ultra detailed, photorealistic, no extra text, no watermark, no people

Avoid in every prompt (negative prompt): `extra bottles, distorted label, misspelled text,
hands, logos of other brands, cartoon, illustration, low resolution`.

---

## 1. Hero slider — 4 images, wide

Size **2400 × 1350 (16:9)**. Keep the bottle on the **right third**; leave the **left half
dark and empty** because the product name and buttons sit there. On phones the picture is
cropped to the centre-right, so keep the bottle away from the right edge.

| File | Prompt |
|---|---|
| `images/hero-marrakesh.jpg` | The Marrakesh perfume bottle standing on a honey-coloured sandstone ledge inside a carved Moroccan arch, warm dusk light falling through a lattice screen, halved oranges, mandarin peel and dates around the base, soft golden dust in the air. Left half of the frame fades into deep navy shadow (#132330). Palette: navy, sand, honey gold. |
| `images/hero-atash.jpg` | The Atash perfume bottle on rough black volcanic rock, a glowing ember-orange light behind it, thin smoke curling upward, floating sparks, cinnamon sticks, clary sage leaves and pink peppercorns on the rock. Left half of the frame falls into deep navy-black shadow. Palette: black, copper, flame orange. |
| `images/hero-raaz.jpg` | The Raaz perfume bottle on flowing blush-pink silk, pink peony blooms, fresh raspberries and a slice of green melon beside it, water droplets, soft morning window light. Left half of the frame darkens into deep navy with a few out-of-focus petals. Palette: blush, rose, cream, navy. |
| `images/hero-ruby-lure.jpg` | The Ruby Lure perfume bottle under a single spotlight on polished dark red marble, raw ruby crystals, saffron threads and whole almonds scattered around it, soft light rays through haze, reflections on the marble. Left half of the frame in near-black garnet shadow. Palette: garnet, oxblood, gold. |

## 2. Product cards — 3 images per perfume, tall

Size **1200 × 1600 (3:4)**. These appear in the product grid, the shop page and the
product page.

| File | Use | Prompt |
|---|---|---|
| `products/<name>.png` | Main card image | Clean studio packshot of the bottle, centred, standing on a small plinth, plain backdrop in the perfume's colour (see below), soft shadow, plenty of space around the bottle. |
| `products/<name>-2.png` | Shown **on hover**, and as the small overlapping picture in "Find your moment" | Close-up of the same bottle at a three-quarter angle, the label sharp, its key ingredients in the foreground out of focus, more dramatic light. |
| `products/<name>-3.png` | Third view on the product page | Flat lay of the perfume's ingredients on a matching surface with the bottle lying at an angle. |

Replace `<name>` with `marrakesh`, `atash`, `raaz`, `ruby-lure`.

| Perfume | Backdrop colour | Ingredients to show |
|---|---|---|
| Marrakesh | warm sand and ivory | orange slices, mandarin peel, white flowers, dates |
| Atash | deep brown and copper | clary sage, green apple slice, cinnamon, pink pepper, amber resin |
| Raaz | blush pink | raspberries, melon, pink peony, jasmine, water lily, sandalwood |
| Ruby Lure | dark garnet red | saffron threads, bitter almonds, jasmine, cedar shavings, ruby crystals |

## 3. Full-width banners — 2 images, wide

Size **2400 × 1350 (16:9)**. White text sits on top, so keep them moody and not too bright.

| File | Where | Prompt |
|---|---|---|
| `images/banner-collection.jpg` | "Scents that stay. Memories that last." Text is in the **centre**. | All four Orhan perfume bottles standing on rough-cut pale limestone blocks of different heights, two bottles on the left and two on the right, the centre of the frame left empty, soft beige linen curtains behind, warm low side light, long shadows. Palette: stone, linen, taupe. |
| `images/banner-story.jpg` | "More than a scent. It's a moment." Text is on the **left**. | A perfumer's marble workbench at night, glass beakers and droppers, a single Orhan bottle on the right side catching a warm light, deep navy marble with fine gold veins (#132330), the left half dark and empty. Palette: navy, brass, ivory. |

## 4. Mood tiles — 2 images

Size **1800 × 1260 (3:2)**. Text sits at the **bottom left**, so keep the bottles to the right.

| File | Prompt |
|---|---|
| `images/tile-day.jpg` | The Marrakesh and Raaz bottles side by side on a sunlit ivory stone table, sheer white curtain moving in a breeze, citrus slices and pink petals, bright airy morning light, bottles on the right of the frame. |
| `images/tile-night.jpg` | The Atash and Ruby Lure bottles side by side on dark marble, candlelight and an amber glow, smoke wisps, saffron and ruby crystals, bottles on the right of the frame, deep shadows on the left. |

## 5. Our story page — 2 images

Size **1600 × 2000 (4:5)**.

| File | Prompt |
|---|---|
| `scenes/atelier.jpg` | A calm perfumer's atelier in soft daylight, ivory linen drape, glass beakers, two Orhan bottles on a sand-coloured plinth, a navy wall behind. |
| `scenes/story.jpg` | Close-up of perfume ingredients being measured into a glass beaker beside an Orhan bottle, golden hour light, ivory and navy palette. |

---

## 6. Hero videos (optional) — 4 clips

Each hero slide plays a video if one exists, on top of its photo. Make them **from your
hero photos** with an image-to-video tool (Google Veo, Kling, Runway, Sora, Hailuo):
upload the hero photo as the first frame and use the prompt below.

Export: **MP4 (H.264), 1920 × 1080, 6–8 seconds, no sound, under 4 MB each.**
Save as `images/hero-<name>.mp4` (`hero-marrakesh.mp4`, `hero-atash.mp4`, `hero-raaz.mp4`,
`hero-ruby-lure.mp4`). Clips up to 30 MB in total are packed into `orhan-share.html`.

Add to every video prompt:
> The perfume bottle stays completely still and unchanged, label text sharp and unchanged.
> Very slow cinematic camera push-in. Seamless loop. No people, no hands, no new text.

| Clip | Motion prompt |
|---|---|
| Marrakesh | Warm dust motes drift through the sunbeams, lattice shadows shift slowly across the wall as the sun moves, palm leaves sway gently in the background, a white blossom petal falls. |
| Atash | Smoke curls and rises behind the bottle, glowing embers float upward, the lava glow behind the rocks pulses softly, light flickers across the glass. |
| Raaz | Pink petals fall slowly through the frame, water droplets glisten on the peonies, a soft mist drifts across the background, light shimmers on the wet marble. |
| Ruby Lure | Light rays sweep slowly through haze, rose petals drift down, the velvet curtain moves slightly in a breeze, sparkles glint across the faceted crystal cap. |

## Checklist

- 4 hero images in `images/`
- 12 product images in `products/` (3 per perfume; the main one alone is enough to start)
- 2 banners and 2 tiles in `images/`
- 2 story images in `scenes/`

After adding images or videos, run `python build.py`. It writes `orhan-share.html` with every
photo (and videos up to 30 MB) packed inside. That one file is the one to send on WhatsApp.
