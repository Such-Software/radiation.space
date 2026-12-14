"""Build a schematic International Space Station for the 3D explorer, as apps/viz3d/models/iss.glb.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
        --python apps/viz3d/models/iss.py

The model is schematic: the main elements at their published sizes and in their assembled
arrangement, with representative fittings and payloads. Sizes are rounded public figures (NASA ISS
reference guide): integrated truss about 109 m, solar array wings about 35 m by 12 m, pressurized
modules 4 to 4.6 m in diameter. References:
https://www.nasa.gov/wp-content/uploads/2023/12/iss-2024-calendar.pdf
https://www.nasa.gov/blogs/spacestation/2023/06/15/nasa-spacewalkers-finish-installing-roll-out-solar-array/

Axes follow the station's flight attitude (LVLH): +X along the velocity, +Y to port, +Z to the
zenith. The exporter converts to glTF's +Y-up; the explorer rotates the model into the orbit
frame. Solar array wings are separate nodes named "array_port_*" and "array_stbd_*", each with its
origin on the truss axis, so the explorer can turn them toward the Sun about the truss (the alpha
joints).

Output is deterministic for a given Blender version. Commit the .glb with this script.
"""
import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'iss.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)


# ------------------------------------------------------------------ materials
def material(name, color, metallic=0.0, roughness=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    return m


SEAL = material('hatch_graphite', (.085,.12,.18), metallic=.26, roughness=.4)
GLASS = material('cupola_glass', (.014,.055,.12), metallic=.2, roughness=.15)
GOLD = material('solar_mast', (.93,.54,.19), metallic=.28, roughness=.5)
ROLLOUT = material('roll_out_cells', (.03,.04,.1), roughness=.35)
WHITE = material('module_white', (0.82, 0.82, 0.8), roughness=0.75)
BLANKET = material('module_blanket', (0.9, 0.88, 0.82), roughness=0.9)
TRUSS = material('truss', (0.55, 0.56, 0.58), metallic=0.6, roughness=0.45)
RADIATOR = material('radiator', (0.93, 0.93, 0.95), roughness=0.5)
# The cell pattern is drawn by the explorer (station.js): an image inside the .glb would load
# through a blob: URL, which the site's content security policy refuses.
CELLS = material('solar_cells', (0.05, 0.08, 0.2), roughness=0.35)
RUSSIAN_CELLS = material('solar_cells_ru', (0.05, 0.08, 0.2), roughness=0.4)


def put(obj, name, mat, parent=None):
    obj.name = name
    obj.data.name = name
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def box(name, size, loc, mat, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return put(o, name, mat, parent)


def cyl(name, length, diameter, loc, axis, mat, parent=None, verts=24):
    rot = {'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0), 'z': (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=diameter / 2, depth=length, location=loc, rotation=rot)
    o = bpy.context.active_object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return put(o, name, mat, parent)


def wing(name, width, length, loc, mat, parent=None):
    """A solar array blanket in the Y-Z plane (facing +X when the alpha joint is at zero): `width`
    along the truss, `length` along Z, with the cell texture running along the length."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.active_object
    o.scale = (length, width, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = (0, -math.pi / 2, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return put(o, name, mat, parent)


def empty(name, loc):
    bpy.ops.object.empty_add(location=loc)
    e = bpy.context.active_object
    e.name = name
    return e


# ------------------------------------------------------------------ pressurized modules (along X, nadir of the truss)
# US segment, from aft to forward: Unity (Node 1), Destiny (US Lab), Harmony (Node 2)
cyl('node1_unity', 5.5, 4.6, (-1.0, 0, 0), 'x', WHITE)
cyl('destiny', 8.5, 4.3, (6.0, 0, 0), 'x', WHITE)
cyl('node2_harmony', 7.2, 4.4, (13.8, 0, 0), 'x', WHITE)
cyl('pma2', 2.4, 2.0, (18.6, 0, 0), 'x', WHITE, verts=16)
# Off Harmony: Columbus to starboard, Kibo to port; off Unity: Tranquility (Node 3) to port, with the Cupola
cyl('columbus', 6.9, 4.5, (13.8, -5.6, 0), 'y', WHITE)
cyl('kibo_jpm', 11.2, 4.4, (13.8, 7.8, 0), 'y', WHITE)
cyl('kibo_elm', 4.2, 4.4, (13.8, 7.8, 3.8), 'z', WHITE)
cyl('node3_tranquility', 6.7, 4.5, (-1.0, 5.6, 0), 'y', WHITE)
cyl('cupola', 1.5, 2.9, (-1.0, 5.6, -2.9), 'z', WHITE, verts=7)
cyl('airlock_quest', 5.5, 4.0, (-1.0, -5.0, 0), 'y', BLANKET)
# Russian segment, aft: Zarya (FGB), Zvezda (service module)
cyl('pma1', 2.0, 2.4, (-4.8, 0, 0), 'x', WHITE, verts=16)
cyl('zarya', 12.6, 4.1, (-12.1, 0, 0), 'x', BLANKET)
cyl('zvezda_small', 6.0, 2.9, (-21.4, 0, 0), 'x', BLANKET)
cyl('zvezda_large', 7.1, 4.15, (-27.9, 0, 0), 'x', BLANKET)
for side, y in (('port', 1), ('stbd', -1)):
    box(f'zvezda_array_{side}', (3.0, 13.0, 0.05), (-26.0, y * 9.0, 0), RUSSIAN_CELLS)

# ------------------------------------------------------------------ laboratories and fittings
# Pressure-shell end collars, service module bands and docking hatches.
for i, (x, diameter) in enumerate(((-31.4, 4.3), (-24.5, 4.3), (-18.3, 4.2), (-6, 4.2),
                                   (-3.6, 4.7), (1.8, 4.7), (10.1, 4.6), (17.4, 4.6))):
    cyl(f'collar_{i}', .42, diameter, (x, 0, 0), 'x', SEAL, verts=16)
for y in (-9.1, 13.5):
    cyl('lab_hatch', .26, 3.7, (13.8, y, 0), 'y', SEAL, verts=16)
    cyl('lab_plate', .4, 2.6, (13.8, y, 0), 'y', WHITE, verts=16)
for x in (3.6, 6.1, 8.6, 12.3, 15.4):
    cyl('lab_band', .18, 4.46, (x, 0, 0), 'x', TRUSS, verts=16)
cyl('aft_dock', 1.6, 2.35, (-32.2, 0, 0), 'x', WHITE, verts=16)
cyl('aft_port', .45, 1.9, (-33.05, 0, 0), 'x', SEAL, verts=16)
cyl('forward_port', .4, 2.15, (19.96, 0, 0), 'x', SEAL, verts=16)
cyl('cupola_glass', .18, 2.48, (-1, 5.6, -3.66), 'z', GLASS, verts=7)
cyl('kibo_cap', .25, 4.5, (13.8, 7.8, 5.85), 'z', TRUSS, verts=16)
box('kibo_exposed', (5, 5.3, 1.1), (13.8, 16.15, 0), TRUSS)
for x in (12.2, 14.1, 15.5):
    box('kibo_experiment', (1.05, 3.4, 1.8), (x, 16.35, .24), BLANKET)
# Russian multi-purpose laboratory and nadir docking node.
cyl('nauka', 12.2, 4.1, (-26.9, 0, -8.0), 'z', BLANKET)
for z in (-3.5, -9.8, -13.9):
    cyl('nauka_band', .45, 4.2, (-26.9, 0, z), 'z', TRUSS, verts=16)
cyl('prichal', 3.3, 3.7, (-26.9, 0, -15.8), 'z', WHITE, verts=12)
cyl('rassvet', 6, 2.4, (-8, 0, -5), 'z', WHITE, verts=16)
cyl('poisk', 4, 2.5, (-20.2, 0, 3), 'z', WHITE, verts=16)
for side, sign in (('port', 1), ('stbd', -1)):
    box(f'nauka_array_{side}', (3.2, 10, .06), (-26.9, sign * 7.1, -10.8), RUSSIAN_CELLS)
    for x in (-26, -26.9):
        box('service_hinge', (1.25, 2, .55), (x, sign * 2.3, 0 if x == -26 else -10.8), TRUSS)

def rod(name, a, b, width, mat=TRUSS):
    d = Vector(b) - Vector(a)
    obj = cyl(name, d.length, width, (Vector(a) + Vector(b)) / 2, 'z', mat, verts=6)
    obj.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()

# ------------------------------------------------------------------ integrated truss
TRUSS_Z = 4.6
box('truss_s0', (4.5, 13.4, 3), (6, 0, TRUSS_Z), TRUSS)
cyl('mast_s0', 3, 1.2, (6, 0, TRUSS_Z - 2.2), 'z', TRUSS, verts=12)
for side, s in (('port', 1), ('stbd', -1)):
    # Open lattice, alternating diagonals on both faces. The copper solar rotary
    # joints separate the fixed center from the photovoltaic sections.
    for x in (4.72, 7.28):
        for z in (TRUSS_Z - 1.33, TRUSS_Z + 1.33):
            box('truss_rail', (.31, 42, .31), (x, 27.6 * s, z), RADIATOR)
        for i in range(12):
            y = (6.7 + i * 3.5) * s
            h = 1.3 if i % 2 else -1.3
            rod('diagonal', (x, y, TRUSS_Z + h), (x, y + 3.5 * s, TRUSS_Z - h), .31)
    for y in (7, 14, 21, 27, 34, 41, 48):
        box('truss_bay', (2.75, .48, 2.75), (6, y * s, TRUSS_Z), TRUSS)
    for y in (8.8, 17, 24, 31, 45):
        box('equipment', (2.5, 3.25, 2.45), (6, s * y, TRUSS_Z), BLANKET)
    cyl('sarj', 1.3, 4.1, (6, 26.9 * s, TRUSS_Z), 'y', GOLD, verts=16)
    # Three folded-out heat rejection panels each side. Separate leaves reveal
    # the hinges and gaps between the thermal panels in close-up.
    for k in range(3):
        y = s * (11.2 + 4.1 * k)
        box('radiator_root', (2, 1, 3.6), (4.4, y, TRUSS_Z), SEAL)
        box('radiator_hinge', (20.9, .15, .28), (-6.5, y, TRUSS_Z), TRUSS)
        for i in range(8):
            leaf = box('radiator_leaf', (2.5, .12, 3.42), (2.65 - 2.6*i, y, TRUSS_Z), RADIATOR)
            leaf.rotation_euler.x = s * .46
    # Truss-mounted instruments and cargo carriers.
    box('carrier', (5.1, 3.8, 1), (5.8, s*22.8, 6.6), TRUSS)
    for k in (-1, 1):
        box('payload', (1.9, 2.7, 1.45), (5.8 + k * 1.2, s*22.8, 7.65), WHITE)
# A representative parked pose of the station's remote manipulator.
arm = [(7, -3, 6.1), (6, -4, 9), (0, -7, 11), (-6, -5, 10), (-7.5, -4.5, 8.5)]
for a, b in zip(arm, arm[1:]):
    rod('arm', a, b, .58, WHITE)
for loc in arm:
    cyl('arm_joint', 1.25, 1.1, loc, 'y', SEAL, verts=10)

# ------------------------------------------------------------------ solar array wings
# Two blankets and a central mast on each wing. The newer roll-out arrays
# shade parts of six wings. The attachment points and parked angles are illustrative.
for side, sgn in (('port', 1), ('stbd', -1)):
    for k, y in enumerate((34.0, 48.0)):
        pivot = empty(f'array_{side}_{k}', (6, sgn*y, TRUSS_Z))
        for half, wz in (('zen', 1), ('nad', -1)):
            for off in (-3.05, 3.05):
                wing('blanket', 5.5, 34, (0, off, wz * 19.5), CELLS, parent=pivot)
            box('array_spine', (.36, .45, 35.5), (0, 0, wz * 19), GOLD, pivot)
            for z in (2.35, 36.6):
                box('array_end', (.4, 11.7, .33), (0, 0, wz*z), GOLD, pivot)
            if k == 1 or wz == sgn:
                panel = wing('roll_out', 6, 18.2, (1.12, 0, 11.7*wz), ROLLOUT, parent=pivot)
                panel.rotation_euler.y = .09 * wz
                box('roll_out_base', (.75, 6.25, .7), (.42, 0, 2.7*wz), RADIATOR, pivot)
                box('roll_out_tip', (.25, 6.25, .23), (1.95, 0, 20.8*wz), GOLD, pivot)
        cyl('gimbal', 4.2, 3.9, (0, 0, 0), 'y', SEAL, parent=pivot, verts=12)
        box('pv_arm', (4, 1.2, .85), (8, sgn*(y-4.5), TRUSS_Z), TRUSS)
        box('pv_radiator', (3.5, .16, 13), (9.5, sgn*(y-4.5), TRUSS_Z - 6.7), RADIATOR)

# Join static pieces by material within each moving assembly to reduce draw calls.
batches = {}
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    if obj.active_material not in (CELLS, ROLLOUT, RUSSIAN_CELLS):
        while len(obj.data.uv_layers):
            obj.data.uv_layers.remove(obj.data.uv_layers[0])
    batches.setdefault((obj.parent, obj.active_material), []).append(obj)
for (parent, mat), objs in batches.items():
    if len(objs) < 2:
        continue
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = ('core' if parent is None else parent.name) + '_' + mat.name
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_materials='EXPORT')
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
