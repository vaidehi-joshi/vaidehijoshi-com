# vaidehijoshi.com

My portfolio: one scroll, one sip of coffee. Built with Astro, TypeScript and three.js.

```sh
npm install
npm run dev      # local dev server
npm run build    # type-check, then build to dist/
npm run preview  # serve the build
```

- `src/pages/index.astro`: the page, and the words that appear along the way
- `src/data`: the facts. `site.ts` has the name, links and page metadata; `works.ts` has the jobs, projects, highlights and skills
- `src/film`: the film. `timing.ts` says when things happen, `kit.ts` is the camera and renderer, `cup.ts` is the way into the coffee and home again, and `film.ts` is the sky in between
- `src/components/Works.astro`: the gallery and the plain list
- `scripts/pictures.mjs`: retakes the loading picture, the social image and the icons. Run it after changing how the opening looks
- `public/privacy.html`: privacy policy for the Video Generator Google OAuth app. Keep its URL

Without WebGL or JavaScript the page is a normal one with the same words, and with reduced motion it is a set of still pictures.
