# Lamborghini Aventador LP 700-4 Interactive Studio

The browser showroom and driving preview are ready in `WebSimulator`. The vehicle is an original, procedural GLB reconstruction built from the supplied multi-angle reference. It has a low wedge body, scissor doors, separate bonnet and engine cover, an interior, detailed wheels and brakes, and controllable lights. The web app loads the generated GLB itself.

## Run locally on Windows

1. Install Node.js 20 or newer.
2. Open `D:\Lamborghini_Aventador_3D\WebSimulator` in a terminal.
3. Run `npm install` the first time.
4. Run `npm run dev` and open the local URL printed in the terminal (normally `http://localhost:5173`).

You can also double-click `WebSimulator\run-local.bat`.

## Controls

- Drag to orbit; scroll to zoom; right-drag to pan. Use the camera strip for Front, Rear, Side, Cockpit, Top, Orbit, or Free views.
- Select **Test Drive**, then use **W / Up** to accelerate, **S / Down** to brake and reverse, **A / Left** and **D / Right** to steer, **Space** for handbrake, and **R** to reset. The Drive panel has touch and mouse controls too.
- The Doors, Lights, Drive, and Design panels operate the loaded GLB's named pivots, lights, paint, and rim materials.
- Use the upload button to load another `.glb` file into the viewer.

## Asset and source files

- `Lamborghini_Aventador.glb` — exported vehicle asset, with embedded materials and textures.
- `WebSimulator/public/models/Lamborghini_Aventador.glb` — the exact GLB loaded by the website.
- `WebSimulator/scripts/generate-model.mjs` — procedural vehicle source and GLB export pipeline (`npm run model:build`).
- `WebSimulator/src/App.tsx` — showroom, configurator, and driving simulation.
- `Textures` — generated carbon and leather microtextures, also embedded in the GLB.
- `Documentation/asset-manifest.json` — exported node names, dimensions, materials, and animation clips.
- `Documentation/MODEL-NODES.md` — quick map from named GLB parts to the showroom controls.
- `Renders` — browser screenshots from the showroom, test track, and mobile layout.

## Build and verify

```powershell
cd D:\Lamborghini_Aventador_3D\WebSimulator
npm run build
npm run test:browser
```

The browser verification opens Chrome, checks the GLB hierarchy and clips, then exercises the car controls, uploads, and responsive layout. It writes preview screenshots to `Renders`.

## Current scope

The procedural GLB and website are available now. The Blender `.blend` source project is deferred as requested while Blender installation remains paused. `BlenderScripts/README.md` records that pending deliverable. The model is a stylized, editable reconstruction from the supplied reference, not a scan or factory CAD model. The GLB preserves mesh hierarchy, materials, embedded textures, and supported animation clips; Blender-specific modifiers are not part of the export.
