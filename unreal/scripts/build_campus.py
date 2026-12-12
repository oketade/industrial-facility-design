# ---------------------------------------------------------------------------
# unreal/scripts/build_campus.py — builds the Industrial Campus level in
# Unreal Engine 5 from the modular GLB kit. Runs inside the Unreal Editor:
#
#   UnrealEditor.exe IndustrialCampus.uproject -ExecutePythonScript="<path>\build_campus.py"
#   (unreal/run.ps1 does this for you)
#
# Steps
#   1. Import every GLB in unreal/glb as a Static Mesh (Interchange glTF importer).
#   2. Measure two calibration markers to learn how glTF axes map to Unreal axes,
#      so placement is exact regardless of importer conventions.
#   3. Create /Game/Campus/Maps/IndustrialCampus and place the environment and
#      the seven buildings from a layout JSON (data-driven level assembly).
#   4. Add a physically based sky, sun, sky light, height fog, clouds and
#      post-processing, plus cinematic cameras for the renders.
#   5. Save everything.
# ---------------------------------------------------------------------------
import json
import math
import os

import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
UNREAL_DIR = os.path.abspath(os.path.join(HERE, ".."))
GLB_DIR = os.path.join(UNREAL_DIR, "glb")
LAYOUT_FILE = os.environ.get("IFD_LAYOUT") or os.path.join(UNREAL_DIR, "layout_reference.json")
KIT_PATH = "/Game/Campus/Kit"
MAP_PATH = "/Game/Campus/Maps/IndustrialCampus"

SITE_W, SITE_H = 240.0, 160.0
FILES = {
    "production": "production", "rawWarehouse": "raw_warehouse", "finishedWarehouse": "finished_warehouse",
    "loadingYard": "loading_yard", "maintenance": "maintenance", "admin": "admin", "parking": "parking",
}

log = unreal.log
actors_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
eal = unreal.EditorAssetLibrary


# ---- 1. import ---------------------------------------------------------------
def import_glb(name):
    """Import unreal/glb/<name>.glb into /Game/Campus/Kit/<name>; return its Static Mesh."""
    dest = f"{KIT_PATH}/{name}"
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(GLB_DIR, f"{name}.glb"))
    task.set_editor_property("destination_path", dest)
    task.set_editor_property("automated", True)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("save", True)
    asset_tools.import_asset_tasks([task])
    meshes = []
    for path in eal.list_assets(dest, recursive=True, include_folder=False):
        asset = eal.load_asset(path)
        if isinstance(asset, unreal.StaticMesh):
            meshes.append(asset)
    if not meshes:
        raise RuntimeError(f"No Static Mesh was created from {name}.glb")
    if len(meshes) > 1:
        unreal.log_warning(f"{name}.glb produced {len(meshes)} meshes; all will be placed together.")
    log(f"[IFD] imported {name}: {[m.get_name() for m in meshes]}")
    return meshes


def mesh_centre(meshes):
    box = meshes[0].get_bounding_box()
    return (box.min + box.max) * 0.5


# ---- 2. calibration ------------------------------------------------------------
def calibrate():
    """glTF metres (three.js x, z) → Unreal centimetres (X, Y). Returns (vx, vz) per metre."""
    cx = mesh_centre(import_glb("calib_x"))   # marker at three.js (10, 0.5, 0)
    cz = mesh_centre(import_glb("calib_z"))   # marker at three.js (0, 0.5, 10)
    vx = unreal.Vector(cx.x / 10.0, cx.y / 10.0, 0.0)
    vz = unreal.Vector(cz.x / 10.0, cz.y / 10.0, 0.0)
    log(f"[IFD] axis map: three +X -> {vx}, three +Z -> {vz} (cm per m)")
    return vx, vz


def site_to_ue(vx, vz, x, y, h=0.0):
    tx, tz = x - SITE_W / 2.0, y - SITE_H / 2.0     # same mapping as js/scene/world.js toWorld()
    return unreal.Vector(vx.x * tx + vz.x * tz, vx.y * tx + vz.y * tz, h * 100.0)


def yaw_for(vx, vz, rot_deg):
    """three.js rotation.y = -rot maps local +X to (cos a, -sin a) with a = -rot → find matching UE yaw."""
    a = math.radians(-rot_deg)
    tx, tz = math.cos(a), -math.sin(a)
    target = (vx.x * tx + vz.x * tz, vx.y * tx + vz.y * tz)
    return math.degrees(math.atan2(target[1], target[0]) - math.atan2(vx.y, vx.x))


# ---- 3. level ------------------------------------------------------------------
def spawn_mesh(mesh, location, yaw, label, folder):
    actor = actors_sub.spawn_actor_from_object(mesh, location, unreal.Rotator(0.0, 0.0, yaw))
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    return actor


def spawn(cls, location=unreal.Vector(0, 0, 0), rotation=unreal.Rotator(0, 0, 0), label=None, folder="Lighting"):
    actor = actors_sub.spawn_actor_from_class(cls, location, rotation)
    if label:
        actor.set_actor_label(label)
    actor.set_folder_path(folder)
    return actor


def build():
    with open(LAYOUT_FILE, "r", encoding="utf-8") as f:
        layout = {k: v for k, v in json.load(f).items() if not k.startswith("_")}

    vx, vz = calibrate()
    env = import_glb("environment")
    kit = {bid: import_glb(fname) for bid, fname in FILES.items()}

    if eal.does_asset_exist(MAP_PATH):
        level_sub.load_level(MAP_PATH)
        for a in actors_sub.get_all_level_actors():
            actors_sub.destroy_actor(a)
    else:
        level_sub.new_level(MAP_PATH)

    # Environment: pivot = site centre = Unreal origin
    for m in env:
        spawn_mesh(m, unreal.Vector(0, 0, 0), 0.0, "Environment", "Environment")

    # Buildings from layout data
    for bid, p in layout.items():
        if bid not in kit:
            continue
        loc = site_to_ue(vx, vz, p["x"], p["y"])
        yaw = yaw_for(vx, vz, p.get("rot", 0))
        for i, m in enumerate(kit[bid]):
            spawn_mesh(m, loc, yaw, f"{bid}" + (f"_{i}" if i else ""), "Buildings")
        log(f"[IFD] placed {bid} at site ({p['x']}, {p['y']}) rot {p.get('rot', 0)} -> {loc} yaw {yaw:.1f}")

    # ---- 4. lighting & atmosphere ----
    sun = spawn(unreal.DirectionalLight, rotation=unreal.Rotator(0.0, -38.0, 135.0), label="Sun")
    lc = sun.get_component_by_class(unreal.DirectionalLightComponent)
    lc.set_editor_property("intensity", 9.0)
    lc.set_editor_property("atmosphere_sun_light", True)
    lc.set_editor_property("mobility", unreal.ComponentMobility.MOVABLE)
    lc.set_editor_property("dynamic_shadow_distance_movable_light", 60000.0)

    spawn(unreal.SkyAtmosphere, label="SkyAtmosphere")
    sky = spawn(unreal.SkyLight, location=unreal.Vector(0, 0, 2000), label="SkyLight")
    sc = sky.get_component_by_class(unreal.SkyLightComponent)
    sc.set_editor_property("mobility", unreal.ComponentMobility.MOVABLE)
    sc.set_editor_property("real_time_capture", True)
    fog = spawn(unreal.ExponentialHeightFog, label="HeightFog")
    fc = fog.get_component_by_class(unreal.ExponentialHeightFogComponent)
    fc.set_editor_property("fog_density", 0.008)
    try:
        spawn(unreal.VolumetricCloud, label="Clouds")
    except Exception as exc:  # older engines
        unreal.log_warning(f"VolumetricCloud unavailable: {exc}")
    ppv = spawn(unreal.PostProcessVolume, label="PostProcess")
    ppv.set_editor_property("unbound", True)

    # ---- cinematic cameras (used by render_shots.py) ----
    centre = site_to_ue(vx, vz, SITE_W / 2, SITE_H / 2)
    views = {
        "Cam_Overview": (site_to_ue(vx, vz, -60, 260, 160), site_to_ue(vx, vz, 110, 80)),
        "Cam_Entrance": (site_to_ue(vx, vz, 150, 200, 25), site_to_ue(vx, vz, 105, 125, 5)),
        "Cam_Logistics": (site_to_ue(vx, vz, 140, 120, 45), site_to_ue(vx, vz, 60, 55, 5)),
        "Cam_Production": (site_to_ue(vx, vz, -30, -40, 70), site_to_ue(vx, vz, 60, 45, 5)),
        "Cam_Plan": (site_to_ue(vx, vz, 120, 80, 330), centre),
    }
    for name, (eye, look) in views.items():
        rot = unreal.MathLibrary.find_look_at_rotation(eye, look)
        cam = spawn(unreal.CineCameraActor, eye, rot, label=name, folder="Cameras")
        cc = cam.get_cine_camera_component()
        cc.set_editor_property("current_focal_length", 24.0 if name != "Cam_Plan" else 20.0)
        fs = cc.get_editor_property("focus_settings")
        fs.set_editor_property("focus_method", unreal.CameraFocusMethod.DISABLE)
        cc.set_editor_property("focus_settings", fs)

    # ---- 5. save ----
    level_sub.save_current_level()
    eal.save_directory("/Game/Campus", only_if_is_dirty=True, recursive=True)
    log("[IFD] BUILD COMPLETE")


try:
    build()
except Exception as exc:
    unreal.log_error(f"[IFD] BUILD FAILED: {exc}")
    raise
finally:
    if os.environ.get("IFD_QUIT") == "1":
        unreal.SystemLibrary.quit_editor()
