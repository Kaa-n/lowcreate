# LowCreate

LowCreate is a browser-based React drawing studio built with Create React App.

The studio includes a white canvas with a custom background color, brush and shape tools, undo and redo, layer rename/delete/reordering, folders, merge down, and JSON project import/export. The original drawing app remains available at `/origin`.

## Run locally

set `my-app` as the Root Directory


```bash
npm install
npm start
```

Run the tests and production build:

```bash
npm test -- --watchAll=false
npm run build
```

## Project structure

- `src/App.js`: selects the studio or original app by route.
- `src/features/studio/`: canvas, drawing tools, layers, and studio interface.
- `src/legacy/OriginApp.js`: original implementation retained at `/origin`.
- `public/`: app metadata and static assets.


