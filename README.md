# MIORA

An AI-native personal canvas. You start with an empty canvas, describe what you need in plain Turkish, preview the widget that is proposed, and keep it only if you approve it.

> **Status: in development (YZM301).** The interface, widget system and canvas interactions are built and tested with sample data. Authentication, persistence, the live AI connection and deployment are not connected yet.

## Run locally

Requires Node.js 22.12 or newer.

```powershell
npm install
npm run dev
```

The design lab at `http://localhost:5173/dev/lab.html?dolu=1` uses in-memory data and fixed responses. It is not part of the production build.

## Checks

```powershell
npm run typecheck
npm test
npm run test:e2e   # uses the installed Google Chrome
npm run build
```

## Design rule

The model never produces HTML or JavaScript. It may only propose one of seven known widget types as JSON, which is validated against `shared/widgets.ts` before it is shown or stored.
