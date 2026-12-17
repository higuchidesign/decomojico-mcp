# deco mojico design spec (deco-spec v1)

deco mojico is a web tool for decorated text (graphic styles) and short animations.
You describe a design as a **deco-spec** JSON object, call `build_design`, and give the
user the returned link. The link opens deco mojico in their browser, builds the design
there, and lets them edit it and export PNG / JPEG / SVG / PDF / GIF / MP4.
Nothing is stored on a server: the whole design travels inside the link.

## Workflow

1. Look up names with `list_styles`, `list_animations`, `list_shapes`, `list_fonts`.
   Always use the `id` values they return.
2. Write the spec and call `build_design`. Fix anything it reports and call it again.
3. Show the user the `open_url`. Tell them they can edit it and export there.

## Shape of the spec

```json
{
  "format": "deco-spec",
  "version": 1,
  "name": "Christmas sale",
  "canvas": { "size": "sns-square" },
  "background": { "pattern": { "type": "sparkle", "color": "#1e5a40", "background": "#0b3d2e" } },
  "items": [
    { "id": "star", "type": "shape", "shape": "star", "style": "gold", "width": 120, "position": "top-left" },
    { "id": "title", "type": "text", "text": "X'mas\nSALE", "style": "gold", "font": "Dela Gothic One", "position": "center" },
    { "id": "sub", "type": "text", "text": "Dec 20–25  20% OFF", "style": "knockout", "size": 56, "position": "bottom" }
  ],
  "animation": {
    "sound": true,
    "steps": [
      { "item": "star", "kind": "in", "effect": "pop" },
      { "item": "sub", "kind": "in", "effect": "slide", "from": "bottom" },
      { "item": "title", "kind": "in", "effect": "stamp", "perChar": true, "sound": true }
    ]
  }
}
```

## canvas

- `size`: one of the ids from the catalog (`standard` 800×480, `sns-square` 1080×1080,
  `sns-portrait` 1080×1350, `story` 1080×1920, `ogp` 1200×630, `youtube-thumbnail` 1280×720,
  `full-hd`, `x-header`, `wide-banner`, `rectangle`, `a4-portrait`).
- or `width` and `height` in px (100–4000).

## background (pick one; `image` can be combined with the others)

- `{ "color": "#ffffff" }`
- `{ "gradient": { "type": "linear" | "radial", "angle": 135, "colors": ["#ff9a9e", "#fad0c4"] } }`
- `{ "pattern": { "type": "<pattern id>", "color": "#fg", "background": "#bg", "scale": 1.5, "angle": 0 } }`
- `{ "transparent": true }`
- `"image": { "url": "https://…", "fit": "cover" | "contain", "scale": 1, "x": 0, "y": 0 }`
  (`x`, `y` shift the image by a fraction of the canvas, −1.5 to 1.5)

## items (drawn in order: the first is at the back)

Common fields: `id` (your own name, used by `animation`), `position`, `rotate` (degrees).

`position` is one of:
- a word: `center`, `top`, `bottom`, `left`, `right`, `top-left`, `top-right`,
  `bottom-left`, `bottom-right` (kept inside a small margin)
- `{ "x": 540, "y": 300 }` — the item's centre in px
- `{ "x": "50%", "y": "30%" }` — the centre as a share of the canvas

Items that do not fit the canvas are shrunk automatically.

### text
- `text` (use `\n` for a new line), `style` (style id), `font` (font name, optional),
  `weight` (optional), `size` (font size in px, optional — chosen automatically if left out),
  `color` (optional: replaces the style's main fill), `vertical` (true for vertical writing).
- `box` (optional, text only): a band or label behind the text that grows with it and moves with it in
  animations — use this instead of a separate shape whenever text sits on a pill, ribbon or label.
  `true`, or `{ "color": "#e2462c", "radius": 1, "shape": "round", "paddingX": 0.6, "paddingY": 0.3,
  "outline": { "color": "#ffffff", "width": 4 } }`. `radius` 0–1 (1 = pill), `shape` round | notch | bevel |
  concave, paddings are in em, `color: "none"` for an outline-only label.
- Korean text automatically gets a Korean font when the chosen font has none.

### shape
- `shape` (shape id), `width`, `height`, `style` (style id, optional),
  or plain `color` + `outline: { "color": "#222", "width": 2 }`.
- `options`: the shape's own settings, keys and ranges from `list_shapes`
  (e.g. a speech bubble's tail `tx`, `ty`).

### image
- `url` (https), `width`, `height`, `fit` (`cover` | `contain`), `corner` (0–1 rounding).
- Some sites do not allow their images to be exported. The user is told to re-insert them if so.
- The image is loaded by the user's browser when the link is opened, so the URL must be publicly
  readable from any browser (no login, no cookies). Temporary or signed links to files uploaded to a
  chat often cannot be read, or expire. If the image cannot be loaded, deco mojico places an empty
  dashed **photo frame** of the same size instead, and the user can drop their photo into it.
- When the user gives you a photo but you have no public URL for it, still add an `image` item
  (with any placeholder https URL) where the photo should go, and tell the user to select that frame
  in deco mojico and use “画像を入れる / Insert image” to add their photo.

## animation (v10)

- `"sound": false` turns all sound effects off.
- Automatic: `{ "auto": { "mood": "auto" | "soft" | "pop" | "cool" | "jp", "in": true, "out": false } }`
  — background and small parts first, then the title last; few, consistent motions.
- Manual: `steps`, played in order. Each step:
  - `item`: an item `id`; `kind`: `in` | `emphasis` | `out`; `effect`: an id from `list_animations`
  - `start`: `after` (default) | `with` (same time as the previous step) | `click` (waits for a click)
  - `duration`, `delay` (seconds), `from`: `left` | `right` | `top` | `bottom` | `random` (for effects with directions; `random` with `perChar` sends each letter from a different side)
  - `perChar`: `true` or `{ "gap": 0.05, "order": "forward" | "backward" | "center" | "random" }` (text only)
  - `repeat`: number or `"forever"` (emphasis only)
  - `sound`: `true` | `false` | a sound id; `volume`: 0–150 (default 40)
- Each effect has a matching sound. It is on by default for visual / special effects and off for basic
  and dynamic motions.

## Design tips

- Use few motions. Bring in the background and small parts first, and the title last with one
  stronger effect. Too many motions look cheap.
- One or two styles per design. A strong style for the title, a calm one (`knockout`, `outline`,
  `simple-shadow`) for small text.
- Keep text short. Put the main message in the title; details in one sub line.
- Leave a margin; use `position` words rather than exact pixels when you can.
