"""
ALIEN RACING - alien vehicle modelling pass (headless Blender / bpy).

The champion cars read as stacked primitives with hard edges next to the hero kart. This
script models one low-poly hull with real bevels and a light subdivision, in Blender's
native axes (X = width, Y = forward, Z = up), and exports GLB with three material slots that
the game recolours per racer:

    paint  - body colour from the racer palette
    trim   - dark mechanicals / carbon
    glow   - emissive accent (canopy, strips, thrusters)

Every part carries the same three slots in the same order, so joining them preserves the
material indices (Blender collapses slots when the joined objects disagree).

    PYTHONPATH=/home/user/.venv/bpy python3 tools/blender/alien_car.py --out build/cars
"""

import argparse
import math
import os

import bpy
from mathutils import Vector

MATS = {}


# ---------------------------------------------------------------- helpers
def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name: str, color, emission: float = 0.0, metallic: float = 0.0, roughness: float = 0.6):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission > 0:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*color, 1.0)
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def assign_slots(obj) -> None:
    """Every object gets paint/trim/glow in the same order so joins keep indices."""
    obj.data.materials.clear()
    for m in (MATS["paint"], MATS["trim"], MATS["glow"]):
        obj.data.materials.append(m)


def finish(obj, mat_index: int, wedge: float = 0.04, sub: int = 1, segments: int = 2):
    """Bevel + subdivide + apply + flat-shade-then-smooth, then set the material slot."""
    if wedge > 0:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = wedge
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = True
    if sub:
        mod = obj.modifiers.new("subsurf", "SUBSURF")
        mod.levels = sub
        mod.render_levels = sub
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Slots first: clearing the material list resets every polygon's material_index to 0.
    assign_slots(obj)
    for poly in obj.data.polygons:
        poly.use_smooth = True
        poly.material_index = mat_index
    return obj


def cube(name, size, loc, taper_y=None, rot=(0, 0, 0)):
    """A cube scaled to (width, length, height), optionally narrowed along Y (nose/tail)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if taper_y:
        ys = [v.co.y for v in obj.data.vertices]
        ymin, ymax = min(ys), max(ys)
        for v in obj.data.vertices:
            t = (v.co.y - ymin) / max(1e-6, ymax - ymin)
            v.co.x *= taper_y[1] + (taper_y[0] - taper_y[1]) * t
            v.co.z *= 0.75 + 0.25 * (taper_y[1] + (taper_y[0] - taper_y[1]) * t)
    return obj


def cyl(name, radius, depth, loc, axis="Z", verts: int = 14):
    rot = {"Z": (0, 0, 0), "Y": (math.radians(90), 0, 0), "X": (0, math.radians(90), 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return obj


def ball(name, radius, loc, scale=(1, 1, 1), segments: int = 16):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=segments, ring_count=max(6, segments // 2), location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return obj


def join(objs, name: str):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    return obj


# ---------------------------------------------------------------- the vehicle
def build_skimmer():
    """Wide low skimmer: chined teardrop hull, outrigger pods, exposed reactor, swept wing."""
    parts = []

    # main hull - a wedge that is wide and tall at the back, narrowing to a nose
    parts.append(finish(cube("hull", (1.34, 3.10, 0.46), (0, 0.05, 0.50), taper_y=(0.30, 1.0)), 0, 0.16, 1, 2))

    # raised spine / cockpit fairing running nose to tail
    parts.append(finish(cube("spine", (0.66, 1.80, 0.40), (0, -0.15, 0.86), taper_y=(0.35, 0.85)), 0, 0.13, 1, 2))

    # canopy bubble
    parts.append(finish(ball("canopy", 0.40, (0, 0.34, 0.98), (0.92, 1.35, 0.66), 16), 2, 0.0, 1))

    for side in (-1, 1):
        # outrigger pod (the silhouette signature) and its strut back to the hull
        parts.append(finish(cube("pod", (0.44, 1.95, 0.40), (side * 1.05, -0.05, 0.42), taper_y=(0.40, 0.95)), 0, 0.13, 1, 2))
        parts.append(finish(cube("strut", (0.62, 0.22, 0.14), (side * 0.72, -0.05, 0.62)), 1, 0.04, 0, 2))
        # intake fin sweeping up and out from each pod
        parts.append(finish(cube("fin", (0.10, 0.95, 0.52), (side * 1.12, -0.62, 0.72), taper_y=(0.35, 1.0),
                                 rot=(0, math.radians(side * -12), 0)), 0, 0.03, 0, 2))
        # thruster bell + exhaust glow at the pod tail
        parts.append(finish(cyl("bell", 0.20, 0.30, (side * 1.05, -1.12, 0.44), "Y", 14), 1, 0.02, 0, 2))
        parts.append(finish(cyl("flame", 0.13, 0.26, (side * 1.05, -1.30, 0.44), "Y", 12), 2, 0.0, 0))

    # nose blade / splitter
    parts.append(finish(cube("blade", (1.05, 0.62, 0.08), (0, 1.40, 0.30), taper_y=(0.45, 1.0)), 1, 0.03, 0, 2))

    # rear wing on two pylons
    for side in (-1, 1):
        parts.append(finish(cube("pylon", (0.09, 0.12, 0.42), (side * 0.50, -1.02, 0.82)), 1, 0.02, 0, 2))
    parts.append(finish(cube("wing", (1.90, 0.44, 0.08), (0, -1.10, 1.06), taper_y=(0.78, 1.0)), 0, 0.03, 0, 2))

    # reactor ring sitting in the spine, plus glowing flank strips
    parts.append(finish(cyl("reactor", 0.24, 0.12, (0, -0.58, 1.02), "Z", 18), 2, 0.0, 0))
    for side in (-1, 1):
        parts.append(finish(cube("strip", (0.05, 1.90, 0.05), (side * 0.68, 0.02, 0.78)), 2, 0.0, 0))

    car = join(parts, "alien_car")
    return car


# ---------------------------------------------------------------- render + export
def studio():
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 55
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def area(name, energy, size, loc, rot):
        lamp = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
        lamp.data.energy = energy
        lamp.data.size = size
        lamp.location = loc
        lamp.rotation_euler = rot
        scene.collection.objects.link(lamp)

    area("key", 1200, 7, (5, 6, 7), (math.radians(-40), math.radians(28), 0))
    area("rim", 700, 6, (-6, -5, 5), (math.radians(-50), math.radians(-32), 0))
    area("top", 400, 8, (0, 0, 9), (0, 0, 0))

    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.04, 0.11, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    scene.world = world

    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    ground = bpy.context.object
    ground.data.materials.append(material("ground", (0.11, 0.08, 0.17), roughness=0.85))
    return cam


def aim(cam, loc, target=(0, 0, 0.55)):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def render(path: str, resolution: int, samples: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def stats(obj) -> str:
    mesh = obj.data
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    used = sorted({p.material_index for p in mesh.polygons})
    return f"{len(mesh.vertices)} verts / ~{tris} tris / slots used {used} of {len(mesh.materials)}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="build/cars")
    ap.add_argument("--res", type=int, default=560)
    ap.add_argument("--samples", type=int, default=20)
    ap.add_argument("--views", action="store_true", help="render the turntable PNGs")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    reset()
    MATS["paint"] = material("paint", (0.62, 0.08, 0.42), metallic=0.3, roughness=0.32)
    MATS["trim"] = material("trim", (0.07, 0.05, 0.12), metallic=0.7, roughness=0.42)
    MATS["glow"] = material("glow", (0.15, 0.88, 0.98), emission=7.0, roughness=0.3)

    car = build_skimmer()
    print("MESH", stats(car))

    if args.views:
        cam = studio()
        for i, loc in enumerate(((5.2, 6.4, 2.9), (7.4, 0.2, 1.5), (-5.4, -6.0, 3.0))):
            aim(cam, loc)
            render(os.path.join(args.out, f"alien_car_view{i + 1}.png"), args.res, args.samples)

    bpy.ops.object.select_all(action="DESELECT")
    car.select_set(True)
    bpy.context.view_layer.objects.active = car
    glb = os.path.join(args.out, "alien_car.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True)
    print("GLB", glb, os.path.getsize(glb), "bytes")


if __name__ == "__main__":
    main()
