# Beyond Oil

Sustainability, national identity and the future of the UAE.

Presentation by Sviatoslav Gladyshev and Zsófia Szegedi for Anthropology and the Arab World, NYU Abu Dhabi.

**Present:** <https://sviatoslavgladyshev.github.io/beyond-oil/> or open `index.html` (works offline).
**PDF:** [Beyond-Oil.pdf](Beyond-Oil.pdf)

## Controls

| Key | Action |
|---|---|
| → ↓ Space Enter PageDown, or a clicker | Next step |
| ← ↑ Backspace PageUp | Previous step |
| 12 then Enter | Jump to slide 12 |
| F | Full screen |
| G | All slides |
| P | Viewer or Presenter (timer, next step, slides on the second display) |
| R | Phone remote with laser pointer and pen (online version only) |
| B | Black screen |
| D | Settings |
| ? | All shortcuts |

Nothing advances by itself. Move the mouse to show the toolbar, and hover over its timeline for previews.
If 3D is unavailable, still images of the model appear. `?static` forces them and `?nomotion` turns animation off.

The phone remote is off until opened. It sends commands through public relays (HiveMQ, EMQX, ntfy.sh) on a random private channel.

## Edit

Slide text is in `index.html`, marked by number. Then refresh the thumbnails and PDF:

```
npm install
npm run build     # only after changes in src/
npm run export    # thumbnails, still images, PDF (needs Google Chrome)
```

Photo credits and licences are on the last slide. The 3D model is our own illustration, not to scale.
