# vaidehijoshi.com

My portfolio. Built with Astro and TypeScript, with a three.js scene in the hero.

```sh
npm install
npm run dev      # local dev server
npm run build    # type-check, then build to dist/
npm run preview  # serve the build
```

- `src/data/site.ts`: name, links and page metadata
- `src/scene/graph.ts`: the agents, how they connect and what they say
- `src/scene/webgl.ts`: the 3D scene, loaded after the page is ready
- `src/components/StaticNetwork.astro`: the drawing shown without WebGL
- `public/privacy.html`: privacy policy for the Video Generator Google OAuth app. Keep its URL.
