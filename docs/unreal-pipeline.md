# Unreal Engine pipeline

How the 3D world is produced in Unreal and delivered to the browser, and how to re-run it. You never need to click around in Unreal; every step is scripted.

```
 js/scene/models.js + campus.js      tools/export-glb.html        unreal/scripts/build_campus.py        unreal/scripts/render_shots.py
 (modular kit, written as data) ──►  unreal/glb/*.glb       ──►   Unreal level: import, place, light ──► renders/*.png  (slides)
                                     (metres, Y-up, 1 mesh)      from layout_reference.json             export/*.glb  (back to the web)
```

## One-time setup

1. Install **Unreal Engine 5.x** from the Epic Games Launcher (**Unreal Engine → Library → +**). Under **Options** you can untick Android, iOS and Linux to save about 20 GB.
2. Nothing else. The project file `unreal/IndustrialCampus/IndustrialCampus.uproject` enables the Python, Editor Scripting, Interchange (glTF import) and glTF Exporter plugins.

## Run

From the project root in PowerShell:

```powershell
# 1. Build the level (imports GLBs, places buildings from layout data, adds sky/sun/fog/cameras, saves)
powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step build

# 2. Render presentation images (2560×1440) + export glTF from Unreal
powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step render

# Just open the project in the editor to look around
powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step open
```

The first run compiles shaders and can take 10–30 minutes. Later runs take about a minute.

- **Render a participant's layout:** copy the `layout` JSON from a submission into `unreal/layout_reference.json` (or set `$env:IFD_LAYOUT` to another file), then run `build` and `render` again.
- **Use Unreal's export in the web app:** copy `unreal/export/*.glb` to `assets/models/` and set `model: 'assets/models/<name>.glb'` in `js/data/buildings.js`. The loader keeps the pivot and scale; if a file is missing, it falls back to the procedural kit.

## Design decisions (good to mention in the presentation)

- **Data-driven level assembly.** The level is not hand-placed. `build_campus.py` reads the same layout JSON format the web app stores, so any team's design can be rebuilt in Unreal.
- **Axis calibration.** glTF is Y-up and right-handed in metres; Unreal is Z-up and left-handed in centimetres. Instead of hard-coding a conversion, the script imports two marker cubes at known positions and *measures* the mapping. Placement and rotation are then exact.
- **One mesh per building, material slots per surface.** Clean import as a single Static Mesh. The pivot is at the footprint centre, so rotation works like the web app.
- **Lighting is rebuilt, not exported.** Sky Atmosphere, a directional sun, a real-time Sky Light, height fog and volumetric clouds. glTF carries geometry and PBR materials but not lighting, so the browser re-creates the look with its own lights.
