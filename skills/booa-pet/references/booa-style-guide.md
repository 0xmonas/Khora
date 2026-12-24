# BOOA visual style guide

These rules apply to every `$imagegen` call this skill makes — base
extension and row strips alike. They exist to keep generated frames
visually identical to the source onchain BOOA art.

## Identity invariants

When extending or animating a BOOA, the following must remain the same
as the source `references/canonical-base.png`:

- Head shape and proportions
- Eye shape, color, and pupil geometry
- Mouth shape and resting expression
- Skin tone and any markings on the face/body
- Outline color, thickness (1-2 px), and corner sharpness
- Palette: every color in the generated frame must already exist in
  the canonical base, OR be the chosen flat chroma-key background
- Pixel grid cadence: stepped, hard pixel edges with no antialiasing
  smoothing applied

If any of these change between rows, the row fails identity validation
and is repaired or rejected.

## Allowed variation

Only the following may change between frames within a row:

- Limb position and pose
- Body lean / tilt
- Eye state (open / blink / closed / squint)
- Mouth state (closed / open / smile, but the same mouth)
- Position of any prop already present on the base BOOA (held items,
  visible accessories from the onchain `Eyewear`, `Headwear`,
  `Outfit` traits)

## Disallowed in every row

- New props or accessories not present in the base
- Floating stars, motion lines, speed lines, action streaks, dust
- Cast shadows, drop shadows, glow halos
- Soft gradients, antialiasing, painterly rendering
- Backgrounds other than flat chroma-key
- Text, frame numbers, captions, UI panels
- Cropped body parts or poses that cross frame boundaries

## Body extension specifics

When the source is a bust, the extension job must:

- Keep the source pixels for the head and shoulders unchanged in
  position and color
- Add full-body anatomy below: torso, arms, hands, legs, feet
- Match the source palette exactly; sample colors from the source
  rather than inventing new shades
- Match the source outline weight and pixel cadence
- Use any visible onchain `Outfit` trait as the shirt/jacket
  description; do not invent unrelated clothing
- If the source already includes a visible torso or limbs, treat
  those as authoritative and only fill what is missing

The extended full-body sprite must fit cleanly inside one 192x208
atlas cell with safe padding around the silhouette.

## Palette source

The default `Palette` trait for BOOA is `C64`. The Commodore 64
palette is the canonical color space; every generated pixel should
read as one of its 16 hues. If the source art uses a different
declared palette, follow that one instead and do not mix.
