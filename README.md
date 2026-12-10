# YX Hauling Assistant

**SC Cargo Navigator** — A 100% client-side Star Citizen cargo hauling tracker, screenshot OCR contract scanner, multi-stop route optimizer, and 3D cargo bay simulator.

**Live App:** [https://yzhaulingassistant.yuizentech-cloudflare.workers.dev](https://yzhaulingassistant.yuizentech-cloudflare.workers.dev)

---

## Key Features

- **Hauling Manifest & Contract Tracker (`Hauling`)**
  - Track active, in-transit, and completed hauling contracts across **Stanton** and **Pyro**.
  - Full support for multi-pickup and multi-dropoff manifests with **partial SCU delivery** tracking.
  - Automatic SCU container size breakdown (`1`, `2`, `4`, `8`, `16`, `24`, `32 SCU`) and remaining-crate calculations.

- **Local Screenshot OCR Scanner (`New Contract`)**
  - Parse in-game contract screenshots directly in the browser using **Tesseract.js** (`eng.traineddata`).
  - Zero external AI APIs, zero API keys, and zero server uploads.

- **Interactive 3D / 2D Starmap & Route Optimizer (`Map`)**
  - Visualizes Quantum travel routes across Stanton and Pyro with merged per-stop pickup/dropoff manifests.
  - Lightweight pure-SVG **3D orbital yaw/pitch camera rotation**, perspective tilt, right-drag panning, and `3D` / `2D` toggle.
  - Built-in **Mission Timer** to benchmark haul runs.

- **Ship Hangar & 3D Cargo Hold Simulator (`Ship`)**
  - Browse Star Citizen hauling ship presets or design custom cargo grids.
  - Inspect remaining undelivered crates inside a live **Three.js 3D cargo bay** visualizer and SCU grid planner.

- **Field Guide & Changelogs (`Guide` / `Changelogs`)**
  - In-app hauling reference and release history.
  - *(Note: The `Trading` tab is reserved for future expansion.)*

---

## Architecture & Privacy

- **100% Static Client-Side SPA:** Runs entirely in your browser with no backend server, no database, and no API keys required.
- **Browser-Local Persistence:** Contracts, partial delivery states, selected ship, custom ship layouts, and mission timers are stored locally in your browser's `localStorage`. Each visitor has an isolated local workspace.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling & Motion:** Tailwind CSS v4, Lucide React, Motion
- **3D & OCR:** Three.js, Tesseract.js
- **Hosting:** Cloudflare Workers Static Assets (`wrangler.jsonc`)

---

## Project Structure

```text
├── public/                 # Static assets
├── src/
│   ├── components/         # Feature views, NavMap, 3D CargoHold, OCR modal, ShipView
│   ├── data/               # Ship presets, starmap locations, commodities, changelogs
│   ├── utils/              # Cargo math, route planning, OCR parsing helpers
│   ├── App.tsx             # Root state & localStorage persistence
│   └── types.ts            # Shared TypeScript interfaces
├── .node-version           # Node.js 22 runtime pin
├── wrangler.jsonc          # Cloudflare Workers static SPA config
├── vite.config.ts          # Vite build configuration (base: "./")
└── package.json
```

---

## Local Development

**Prerequisites:** Node.js `22+`

```bash
# Install dependencies
npm install

# Start dev server on http://localhost:3000
npm run dev

# Type-check
npm run lint

# Build production static bundle into ./dist
npm run build

# Preview production build locally
npm run preview
```

---

## Deployment (Cloudflare Workers)

This repository is configured for **Cloudflare Workers Builds** via `wrangler.jsonc` and `.node-version`:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Output directory:** `./dist` (with `single-page-application` fallback routing)

> **Disclaimer:** *YX Hauling Assistant is a fan-made community tool for Star Citizen and is not affiliated with Cloud Imperium Games (CIG).*
