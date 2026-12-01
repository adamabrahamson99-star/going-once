# Costumed animal avatars

`avatars-atlas.png` was generated and then style-edited with the built-in OpenAI image generation tool. It is sliced into the stable `0.png` through `23.png` assets by `apps/mobile/scripts/slice-avatars.mjs`. The 24 multiplayer IDs did not change.

## Current style-edit prompt

```text
Use case: style-transfer
Asset type: edited 24-character game avatar sprite atlas
Input images: Image 1 is the edit target and character/layout reference.
Primary request: Restyle the existing 24 costumed animal avatars so they look less anime and more like tactile, lightly three-dimensional storybook miniatures. Keep the concept, animal species, costume, position, and reading order of every character unchanged.
Style/medium: polished 2.5D game UI portraits; softly modeled clay-and-painted-resin character maquettes with believable fur, feathers, cloth, leather, metal and glass; subtle ambient occlusion; warm soft studio key light and restrained rim light; gently painterly surface finish; appealing but not babyish.
Facial design: proportionate animal eyes rather than oversized anime eyes; smaller pupils; more natural muzzle and face planes; varied asymmetry and brows; avoid identical expressions. Expression direction in reading order:
1 raccoon sly side-eye with a closed-mouth smirk;
2 poodle poised and self-assured, subtle closed-mouth smile;
3 corgi confident and serious;
4 owl focused and curious;
5 rabbit theatrically smug;
6 parrot gruff and skeptical;
7 astronaut cat quietly awed, mouth closed;
8 chef bear proud and content;
9 llama cool and aloof;
10 hedgehog stoic;
11 frog regal and mildly unimpressed;
12 penguin determined;
13 bat mysterious with a faint smirk;
14 lion commanding and composed;
15 hippo serene;
16 goat rebellious with a playful scowl;
17 capybara thoughtful and neutral;
18 mole warm and cheerful;
19 otter earnest;
20 tuxedo cat superior with one raised brow;
21 elephant absorbed and focused;
22 red panda adventurous with a small grin;
23 crocodile relaxed and cool;
24 hamster proudly amused.
Composition/framing: preserve the strict 5 by 5 grid from Image 1; exactly one centered head-and-shoulders portrait per occupied cell; same scale and safe margins; first 24 cells occupied and bottom-right 25th cell completely empty; no character crosses a cell boundary.
Color palette: retain the Going Once cream, coral, ink, gold and mint costume accents plus natural animal colors, with richer tonal modeling and restrained saturation.
Constraints: change only rendering style, facial proportions, and expression variety; preserve every species, costume, accessory, grid location and transparent separation from Image 1; genuinely transparent background; readable at 44-64 px; original designs; no text, letters, numbers, circular frames, scenery, logos or watermark.
Avoid: anime, manga, kawaii, chibi proportions, oversized glossy eyes, every character smiling, every mouth open, thick sticker outlines, flat vector shading, plastic toy shine, photorealism.
```

## Initial generation prompt

```text
Use case: stylized-concept
Asset type: 24-character game avatar sprite atlas
Primary request: Create one production-ready sprite atlas of 24 original, funny costumed animal avatar portraits for a lively friends-only auction party game.
Scene/backdrop: genuinely transparent background; a strict 5 by 5 invisible grid; fill the first 24 cells in reading order and leave the bottom-right 25th cell completely empty.
Subject, exact reading order:
1 bandit raccoon in a black-and-white striped shirt and small eye mask;
2 classy white poodle with pearls and a tiny elegant hat;
3 cowboy corgi with neckerchief and hat;
4 detective owl with deerstalker and magnifier;
5 magician rabbit with bow tie and top hat;
6 pirate parrot with tiny tricorn;
7 astronaut cat with bubble helmet;
8 cheerful chef bear with toque and scarf;
9 disco llama with star glasses and shiny collar;
10 knight hedgehog with feathered helmet;
11 royal frog with tilted crown and ruff;
12 aviator penguin with goggles and scarf;
13 fortune-teller bat with head scarf and gold charm;
14 ringmaster lion with red tailcoat and mini top hat;
15 ballerina hippo with tiara and tutu collar;
16 rock-star goat with lightning glasses and studded vest;
17 professor capybara with round spectacles and bow tie;
18 gardener mole with sun hat and overalls;
19 sailor otter with sailor cap and striped neckerchief;
20 tuxedo cat with monocle and bow tie;
21 painter elephant with beret and paint-speckled smock;
22 explorer red panda with safari hat and bandana;
23 jazz crocodile with porkpie hat and teal bow tie;
24 circus strongman hamster with curled mustache and striped singlet.
Style/medium: cohesive polished 2D game UI illustration; flat screen-printed storybook style; bold dark-ink outlines; charming expressive faces; clean readable silhouettes at 44-64 px; original designs only.
Composition/framing: identical head-and-shoulders centered portrait in every cell, same scale and camera angle, generous safe margin inside each cell, no character crossing a cell boundary.
Color palette: cream #FFECC9, coral #FE704E, ink #21152C, gold #FFC943, mint #7FC8A9, with natural fur colors; high contrast.
Constraints: exact 5x5 alignment; exactly one character per occupied cell; bottom-right cell blank; transparent between and behind portraits; no circular frames; no scenery; no text; no letters; no numbers; no logos; no watermark; no copyrighted characters.
```

Run the slicer from the repository root after replacing the atlas:

```powershell
node apps/mobile/scripts/slice-avatars.mjs
```
