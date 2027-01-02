"""
ALIEN RACING - alien vehicle modelling, v2: lofted hull.

v1 (scaled, beveled cubes) rendered as a pink loaf: cube-based parts cannot make a car
silhouette. v2 lofts the hull and the outrigger pods from cross-sections, which is how the
shape actually wants to be described, then adds lofted fins and a real canopy.

Axes: X = width, Y = forward, Z = up. Ground at Z = 0.
Materials: paint / trim / glow, same slot order on every part so joins keep indices.

    PYTHONPATH=/home/user/.venv/bpy python3 tools/blender/alien_car_v2.py --views
"""

import argparse
import math
import os

import bpy  # must be imported first: it puts the Blender binary modules (bmesh, mathutils) on sys.path
import bmesh
from mathutils import Vector

MATS = {}


def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, emission=0.0, metallic=0.0, roughness=0.6):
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
    obj.data.materials.clear()
    for m in (MATS["paint"], MATS["trim"], MATS["glow"]):
        obj.data.materials.append(m)


def finish(obj, mat_index, sub=1, smooth=True):
    if sub:
        mod = obj.modifiers.new("subsurf", "SUBSURF")
        mod.levels = sub
        mod.render_levels = sub
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    assign_slots(obj)
    for poly in obj.data.polygons:
        poly.use_smooth = smooth
        poly.material_index = mat_index
    return obj


def superellipse(n_points, half_w, half_h, power=3.4):
    """Rounded-rectangle section: power 2 = ellipse, higher = squarer."""
    pts = []
    for i in range(n_points):
        t = (i / n_points) * math.tau
        c, s = math.cos(t), math.sin(t)
        x = math.copysign(abs(c) ** (2.0 / power), c) * half_w
        z = math.copysign(abs(s) ** (2.0 / power), s) * half_h
        pts.append((x, z))
    return pts


def loft(name, stations, n_points=16, power=3.4, cap=True):
    """
    stations: list of (y, half_width, half_height, centre_z, power_override)
    Builds a tube by bridging consecutive sections. Cheaper and far better looking than
    beveling primitives: one section ring per station, one quad strip between each pair.
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    rings = []
    for st in stations:
        y, hw, hh, cz = st[0], st[1], st[2], st[3]
        p = st[4] if len(st) > 4 else power
        ring = [bm.verts.new((x, y, cz + z)) for (x, z) in superellipse(n_points, hw, hh, p)]
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    for a, b in zip(rings, rings[1:]):
        for i in range(n_points):
            j = (i + 1) % n_points
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if cap:
        # flat caps look wrong once the tube is subdivided; let them shade with the hull
        pass
    return obj


def cube(name, size, loc, taper_y=None, rot=(0, 0, 0)):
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
            s = taper_y[1] + (taper_y[0] - taper_y[1]) * t
            v.co.x *= s
            v.co.z = (v.co.z) * (0.7 + 0.3 * s)
    return obj


def cyl(name, radius, depth, loc, axis="Z", verts=16):
    rot = {"Z": (0, 0, 0), "Y": (math.radians(90), 0, 0), "X": (0, math.radians(90), 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return obj


def ball(name, radius, loc, scale=(1, 1, 1), segments=18):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=segments, ring_count=max(8, segments // 2), location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return obj


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    return obj


# ------------------------------------------------------------------ the car
def build():
    parts = []

    # ---- hull: nose low and narrow, hips full, tail cut off square with a diffuser
    hull_stations = [
        (1.62, 0.055, 0.045, 0.30, 2.2),
        (1.45, 0.16, 0.09, 0.33),
        (1.15, 0.34, 0.16, 0.38),
        (0.80, 0.50, 0.24, 0.43),
        (0.35, 0.62, 0.31, 0.47),
        (-0.15, 0.68, 0.35, 0.50),
        (-0.65, 0.66, 0.35, 0.52),
        (-1.05, 0.58, 0.32, 0.54),
        (-1.40, 0.42, 0.26, 0.55),
        (-1.58, 0.30, 0.18, 0.55),
    ]
    parts.append(finish(loft("hull", hull_stations, 18, 3.2), 0, 1))

    # ---- outrigger pods, clear of the hull so the silhouette reads at racing distance
    for side in (-1, 1):
        pod_stations = [
            (0.72, 0.10, 0.09, 0.34, 2.2),
            (0.50, 0.19, 0.17, 0.36),
            (0.05, 0.24, 0.21, 0.38),
            (-0.55, 0.24, 0.20, 0.38),
            (-1.05, 0.21, 0.17, 0.37),
            (-1.28, 0.17, 0.13, 0.37),
        ]
        pod = loft("pod", pod_stations, 14, 2.6)
        pod.location = (side * 1.02, 0, 0)
        parts.append(finish(pod, 0, 1))
        # cantilever strut from hull hip to pod
        parts.append(finish(cube("strut", (0.52, 0.20, 0.11), (side * 0.78, 0.18, 0.5)), 1, 0))
        # thruster bell + glow at the pod tail
        parts.append(finish(cyl("bell", 0.19, 0.28, (side * 1.02, -1.36, 0.38), "Y", 16), 1, 0))
        parts.append(finish(cyl("flame", 0.115, 0.22, (side * 1.02, -1.52, 0.38), "Y", 12), 2, 0))
        # swept fin rising out of each pod
        fin = loft("fin", [
            (-0.30, 0.045, 0.02, 0.55),
            (-0.55, 0.055, 0.16, 0.72),
            (-0.90, 0.05, 0.30, 0.92),
            (-1.15, 0.035, 0.34, 1.02),
        ], 10, 2.4)
        fin.location = (side * 1.06, 0, 0)
        parts.append(finish(fin, 0, 1))

    # ---- cockpit: dark glass canopy seated in the hull, with a glow visor band
    canopy = ball("canopy", 0.46, (-0.05, 0.20, 0.72), (0.62, 1.05, 0.55), 18)
    # squash the lower half into the hull so only the bubble shows
    for v in canopy.data.vertices:
        if v.co.z < 0.72:
            v.co.z = 0.72 + (v.co.z - 0.72) * 0.25
    parts.append(finish(canopy, 1, 1))
    visor = cyl("visor", 0.26, 0.08, (-0.05, 0.52, 0.80), "Y", 18)
    visor.scale = (1.0, 1.0, 0.45)
    bpy.ops.object.transform_apply(scale=True)
    parts.append(finish(visor, 2, 0))

    # ---- nose blade
    parts.append(finish(cube("blade", (0.92, 0.46, 0.055), (0, 1.46, 0.20), taper_y=(0.5, 1.0)), 1, 0))

    # ---- rear wing on two pylons
    for side in (-1, 1):
        parts.append(finish(cube("pylon", (0.07, 0.10, 0.40), (side * 0.44, -1.30, 0.86)), 1, 0))
    # the wing is a thin, wide plate: stations along Y with a large half-width do it directly
    wing_stations = [
        (-1.46, 0.86, 0.028, 1.06, 4.0),
        (-1.32, 1.02, 0.045, 1.08, 4.0),
        (-1.18, 0.94, 0.030, 1.05, 4.0),
        (-1.06, 0.70, 0.022, 1.03, 4.0),
    ]
    parts.append(finish(loft("wing", wing_stations, 14, 4.0), 0, 1))

    # ---- reactor ring set into the spine + flank lights
    parts.append(finish(cyl("reactor", 0.20, 0.09, (0, -0.72, 0.80), "Z", 18), 2, 0))
    for side in (-1, 1):
        strip = cube("strip", (0.04, 1.45, 0.05), (side * 0.645, 0.10, 0.62), taper_y=(0.75, 1.0))
        parts.append(finish(strip, 2, 0))

    return join(parts, "alien_car")


# ------------------------------------------------------------------ render
def studio():
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 58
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

    area("key", 900, 6, (4.5, 5.5, 6.5), (math.radians(-40), math.radians(26), 0))
    area("rim", 600, 5, (-5.5, -4.5, 4.5), (math.radians(-48), math.radians(-30), 0))
    area("top", 300, 9, (0, 0, 8), (0, 0, 0))

    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.04, 0.11, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world

    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    ground = bpy.context.object
    ground.data.materials.append(material("ground", (0.11, 0.08, 0.17), roughness=0.85))
    return cam


def aim(cam, loc, target=(0, 0, 0.5)):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def render(path, resolution, samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="build/cars")
    ap.add_argument("--res", type=int, default=600)
    ap.add_argument("--samples", type=int, default=24)
    ap.add_argument("--views", action="store_true")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    reset()
    MATS["paint"] = material("paint", (0.60, 0.07, 0.36), metallic=0.35, roughness=0.30)
    MATS["trim"] = material("trim", (0.06, 0.05, 0.11), metallic=0.75, roughness=0.38)
    MATS["glow"] = material("glow", (0.14, 0.88, 0.98), emission=6.0, roughness=0.3)

    car = build()
    mesh = car.data
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    print(f"MESH {len(mesh.vertices)} verts / ~{tris} tris / slots {sorted({p.material_index for p in mesh.polygons})}")

    if args.views:
        cam = studio()
        for i, loc in enumerate(((5.0, 6.2, 2.6), (7.2, 0.2, 1.3), (-5.2, -5.8, 2.8))):
            aim(cam, loc)
            render(os.path.join(args.out, f"car_v2_view{i + 1}.png"), args.res, args.samples)

    bpy.ops.object.select_all(action="DESELECT")
    car.select_set(True)
    bpy.context.view_layer.objects.active = car
    glb = os.path.join(args.out, "alien_car_v2.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True)
    print("GLB", glb, os.path.getsize(glb), "bytes")


if __name__ == "__main__":
    main()
