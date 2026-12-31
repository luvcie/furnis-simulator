# furnis-simulator

Interactive 3D apartment walkthrough, 2D blueprint floor-plan editor, and custom apartment viewer built with TypeScript and Three.js :D 

![furnis-simulator overview: 2D floor-plan editor, custom 3D viewer, apartment picker, and Blossom Blvd walkthrough](docs/screenshot.png)

This project started by extracting the minified JavaScript bundle and asset packs from the [Petal Row Studio](https://petal-row-studio.openai.chatgpt.site/) 3D apartment walkthrough demo, featured in Joe from OpenAI's video [*Redesign your home with GPT-6.3 Astra*](https://www.youtube.com/watch?v=bhfZ-GUJEI4). From that single minified bundle, it was reconstructed and expanded into a clean, modular application:

- **De-minified & modularized**: Unpacked the monolithic bundle, renamed minified symbols into readable domain code, and split scene, lighting, shaders, UI, layout storage, and export logic into dedicated modules.
- **Migrated to strict TypeScript**: Rewrote the codebase in strict TypeScript (`strict: true`, `allowJs: false`) across all source and test files, with lazy-loaded per-apartment packages and a unit test suite.
- **Decoupled showcase data from the core app**: Extracted the shared furniture catalog and finish palettes into `src/design/` and isolated the original residence into `src/apartments/blossom-blvd/`.
- **Optimized for low-spec hardware / integrated GPUs**: Added Low Spec (default) and High Spec graphics presets, static mesh batching, half-resolution SSAO, mirror/shadow caching, lightweight window-pane shaders, and a camera-movement fast-path with automatic quality settle.
- **Built a 2D Floor-Plan Editor & procedural 3D custom apartment viewer**: Added the ability to measure and build your own apartment from scratch, including angled walls, doors/windows, auto-detected rooms, custom-dimension furniture, and a live Metric/Imperial toggle, then walk through it in 3D.

## Features

- **Apartment Picker & Graphics Presets**: Choose the Blossom Boulevard showcase or any custom apartment you created. New visitors default to Low Spec and can switch to High Spec from the picker or More -> Settings.
- **2D Blueprint Floor-Plan Editor (`+ Create apartment`)**:
  - Metric by default (meters / centimeters, including French comma decimal input) with a live Metric / Imperial toggle.
  - Draw orthogonal or arbitrary angled walls, enter exact tape-measure wall lengths, place doors and windows, and auto-detect enclosed rooms with live floor area readouts (`m²` / `sq ft`).
  - Place catalog furniture or custom-dimension furniture proxies, export/import apartment JSON files, and save directly to browser storage.
- **Procedural 3D Custom Apartment Viewer**: Walk any custom floor plan in First-person, Third-person, or Floor-plan view with sliding wall/furniture collision, finish palettes, and live furniture placement.
- **Blossom Boulevard Showcase Residence**: Full interactive walkthrough, live redesign editor, before/after comparison slider, 3D `.glb` export, and standalone offline `.html` tour export (embeds the built viewer and assets so downloaded tours open offline via `file://`).

## Quickstart

```bash
bun install
bun run dev
```

Opens on port `8765` (or the next free port; override with `--port` or `PORT`).

| Command | Purpose |
|---|---|
| `bun run dev` | Start the local development server |
| `bun run build` | Build the production bundle and per-apartment viewer packages |
| `bun run preview` | Serve the production build locally |
| `bun run typecheck` | Run strict TypeScript checking (`tsc --noEmit`, `strict: true`, `allowJs: false`) |
| `bun test` | Run the unit test suite |

## Project Structure

```text
src/
  main.ts                     # App bootstrap, picker routing, and mode switching
  picker.ts                   # Opening apartment picker & custom map cards
  styles.css                  # Shared shell and picker styles
  global.d.ts                 # Browser global types (window.MEDIA)
  design/
    catalog.ts                # Shared furniture catalog (dimensions, families, metadata)
    finishes.ts               # Shared finish palettes and room style presets
  maps/
    schema.ts                 # ApartmentMap v1 schema, validation, and sanitization
    units.ts                  # Metric (default) & Imperial formatting/parsing
    geometry.ts               # Wall polygons, angled-wall math, half-edge room detection, OBB collision
    storage.ts                # localStorage persistence, starter maps, JSON import/export
    preview.ts                # Live SVG floor-plan thumbnails for the picker
  map-editor/
    map-editor.ts             # 2D blueprint editor UI, tools, inspector, undo/redo
    canvas-view.ts            # Interactive pan/zoom/snap 2D canvas renderer
  custom-viewer/
    build-shell.ts            # Procedural 3D walls, door/window cutouts, floors, and trims
    furniture-mesh.ts         # Procedural 3D catalog and custom-dimension furniture meshes
    custom-viewer.ts          # Three.js walkthrough viewer for custom maps
  apartments/
    catalog.ts                # Registered built-in showcase apartments
    blossom-blvd/             # Self-contained Blossom Boulevard residence module
      viewer.ts               # Lazy-loaded apartment entry point
      manifest.ts             # Asset manifest for public/apartments/blossom-blvd/assets/
      design/                 # Default layouts, storage, migrations, placement rules
      editor/                 # Residence UI, viewport controls, edit session, tour mode
      export/                 # GLB exporter and standalone offline HTML tour generator
      scene/                  # Three.js scene, lighting, shaders, reflections, visitor rig
  assets/                     # Runtime asset manifest loader
  viewer/                     # Shared graphics preset settings
vite.config.ts                # Build config & per-apartment viewer packaging
```
