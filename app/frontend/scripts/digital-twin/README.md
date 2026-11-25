# Digital twin of the shop (home reveal image)

`twin.html` draws the Élité linear graphic (mint outlines like a 3D scan, a perspective floor grid, the three-hexagon mark and labels) over the real shop photo, graded to the brand navy.
Its SVG coordinates are in the 1200x675 crop of `docs/images/meetUs/TiendaConPersonal.jpeg` taken from y=520.

To rebuild `public/experience/counter.webp` and `counter-sm.webp`, run these commands from this folder:

```bash
ffmpeg -y -i ../../../../docs/images/meetUs/TiendaConPersonal.jpeg \
  -vf "crop=1200:675:0:520,scale=1920:1080:flags=lanczos,unsharp=5:5:0.7" -q:v 1 base-1920.jpg
chrome --headless=new --hide-scrollbars --window-size=1920,1080 --screenshot=twin.png twin.html
ffmpeg -y -i twin.png -quality 86 ../../public/experience/counter.webp
ffmpeg -y -i twin.png -vf scale=960:-2:flags=lanczos -quality 84 ../../public/experience/counter-sm.webp
rm base-1920.jpg twin.png
```
