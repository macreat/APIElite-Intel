# Digital twin of the shop (home reveal)

`public/experience/counter*.webp` is a stylized 3D digital twin of the real shop in the Élité linear graphic: mint wireframe edges, floor grid, scan line and the three-hexagon mark.
It was generated on 25-nov-2026 with Higgsfield Nano Banana 2 (16:9, 2752x1536) from `prompt.txt` and four references:

- `docs/images/meetUs/TiendaConPersonal.jpeg`, cropped without the ceiling (the shop layout);
- a frame of `docs/images/meetUs/videoPuntoFisico.mp4` at 21 s (the vitrina in front of the counter);
- `docs/images/meetUs/personal.jpeg`, left part only and with the sticky note painted over (the counter, PC and plants);
- the previous counter render (composition and mood).

The motion on the page (slow drift, scan line, glow) is CSS in `src/styles/experience.css` (`.xp-reveal__img`, `.xp-reveal__scan`), so the image stays sharp and nothing heavy loads.
Animating it as a video needs a Higgsfield plan from Basic up; the free plan refuses video and reference models.

Sizes:

```bash
ffmpeg -i twin.png -quality 88 ../../public/experience/counter-2x.webp
ffmpeg -i twin.png -vf scale=1920:-2:flags=lanczos -quality 86 ../../public/experience/counter.webp
ffmpeg -i twin.png -vf scale=960:-2:flags=lanczos -quality 84 ../../public/experience/counter-sm.webp
```
