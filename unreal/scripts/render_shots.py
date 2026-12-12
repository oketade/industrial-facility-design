# ---------------------------------------------------------------------------
# unreal/scripts/render_shots.py — renders presentation images from the
# cameras created by build_campus.py, and exports the Unreal-processed kit
# back to glTF for the web app.
#
# Waits for shader compilation and streaming to settle before each shot.
# Output: unreal/renders/*.png   and   unreal/export/*.glb
# ---------------------------------------------------------------------------
import os
import shutil

import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
UNREAL_DIR = os.path.abspath(os.path.join(HERE, ".."))
RENDER_DIR = os.path.join(UNREAL_DIR, "renders")
EXPORT_DIR = os.path.join(UNREAL_DIR, "export")
MAP_PATH = "/Game/Campus/Maps/IndustrialCampus"
RES = (int(os.environ.get("IFD_RES_X", "2560")), int(os.environ.get("IFD_RES_Y", "1440")))
WARMUP_SECONDS = float(os.environ.get("IFD_WARMUP", "45"))

level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actors_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)


def export_gltf():
    """Export each kit Static Mesh with Unreal's glTF exporter (plugin: GLTFExporter)."""
    if not hasattr(unreal, "GLTFExporter"):
        unreal.log_warning("[IFD] GLTFExporter plugin not available; skipping glTF export.")
        return
    options = unreal.GLTFExportOptions()
    for path in unreal.EditorAssetLibrary.list_assets("/Game/Campus/Kit", recursive=True, include_folder=False):
        asset = unreal.EditorAssetLibrary.load_asset(path)
        if isinstance(asset, unreal.StaticMesh) and not asset.get_name().startswith("calib"):
            out = os.path.join(EXPORT_DIR, f"{asset.get_name()}.glb")
            ok = unreal.GLTFExporter.export_to_gltf(asset, out, options, set())
            unreal.log(f"[IFD] glTF export {asset.get_name()} -> {out}: {ok}")


level_sub.load_level(MAP_PATH)
cams = sorted([a for a in actors_sub.get_all_level_actors() if isinstance(a, unreal.CineCameraActor)],
              key=lambda a: a.get_actor_label())
state = {"t": 0.0, "i": 0, "task": None, "phase": "warmup"}
screenshot_dir = os.path.join(unreal.Paths.project_saved_dir(), "Screenshots")


def collect():
    """Copy newly written screenshots from Saved/Screenshots into unreal/renders."""
    for root, _, files in os.walk(screenshot_dir):
        for f in files:
            if f.lower().endswith(".png"):
                shutil.copy2(os.path.join(root, f), os.path.join(RENDER_DIR, f))


def tick(dt):
    state["t"] += dt
    if state["phase"] == "warmup":
        if state["t"] >= WARMUP_SECONDS:   # shaders compiled, sky captured, streaming done
            state["phase"] = "shoot"
        return
    if state["phase"] == "shoot":
        task = state["task"]
        if task is not None and not task.is_task_done():
            return
        if state["i"] >= len(cams):
            state["phase"] = "done"
            collect()
            export_gltf()
            unreal.log("[IFD] RENDER COMPLETE")
            unreal.unregister_slate_post_tick_callback(handle)
            if os.environ.get("IFD_QUIT") == "1":
                unreal.SystemLibrary.quit_editor()
            return
        cam = cams[state["i"]]
        name = f"{cam.get_actor_label().replace('Cam_', 'campus_').lower()}.png"
        unreal.log(f"[IFD] rendering {name}")
        state["task"] = unreal.AutomationLibrary.take_high_res_screenshot(RES[0], RES[1], name, camera=cam)
        state["i"] += 1


handle = unreal.register_slate_post_tick_callback(tick)
