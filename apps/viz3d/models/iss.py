"""Build a schematic International Space Station for the 3D explorer, as apps/viz3d/models/iss.glb.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
        --python apps/viz3d/models/iss.py

The model is schematic: the main elements at their published sizes and in their assembled
arrangement, without detail below a few meters. Sizes are rounded public figures (NASA ISS
reference guide): integrated truss about 109 m, solar array wings about 35 m by 12 m, pressurized
modules 4 to 4.6 m in diameter.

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
    bpy.ops.object.transform_apply(scale=True)
    return put(o, name, mat, parent)


def cyl(name, length, diameter, loc, axis, mat, parent=None, verts=24):
    rot = {'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0), 'z': (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=diameter / 2, depth=length, location=loc, rotation=rot)
    o = bpy.context.active_object
    bpy.ops.object.transform_apply(rotation=True)
    return put(o, name, mat, parent)


def wing(name, width, length, loc, mat, parent=None):
    """A solar array blanket in the Y-Z plane (facing +X when the alpha joint is at zero): `width`
    along the truss, `length` along Z, with the cell texture running along the length."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.active_object
    o.scale = (length, width, 1)
    bpy.ops.object.transform_apply(scale=True)
    o.rotation_euler = (0, -math.pi / 2, 0)
    bpy.ops.object.transform_apply(rotation=True)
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

# ------------------------------------------------------------------ integrated truss (along Y, above Destiny)
TRUSS_Z = 4.6
box('truss_s0', (4.5, 13.4, 3.0), (6.0, 0, TRUSS_Z), TRUSS)
box('truss_port', (3.0, 41.0, 3.0), (6.0, 27.2, TRUSS_Z), TRUSS)
box('truss_stbd', (3.0, 41.0, 3.0), (6.0, -27.2, TRUSS_Z), TRUSS)
cyl('mast_s0', 3.0, 1.2, (6.0, 0, TRUSS_Z - 2.2), 'z', TRUSS, verts=12)

# Main radiators on S1 and P1: three panels each, edge-on to the truss, hanging toward the nadir and aft
for side, y in (('port', 1), ('stbd', -1)):
    for k in range(3):
        box(f'radiator_{side}_{k}', (22.0, 0.08, 3.4), (-6.0, y * (12.0 + 4.0 * k), TRUSS_Z - 1.5), RADIATOR)

# ------------------------------------------------------------------ solar array wings
# Four photovoltaic modules (P4, P6, S4, S6), each with two wings reaching zenith and nadir from a
# beta gimbal, 35 m by 12 m, their width along the truss. Each module is a node on the truss axis,
# so it can rotate about the truss (alpha joint); at zero the cells face +X.
for side, sgn in (('port', 1), ('stbd', -1)):
    for k, y in enumerate((34.0, 48.0)):
        pivot = empty(f'array_{side}_{k}', (6.0, sgn * y, TRUSS_Z))
        for half, wz in (('zen', 1), ('nad', -1)):
            wing(f'array_{side}_{k}_{half}', 11.6, 34.0, (0, 0, 0), CELLS, parent=pivot).location = (0, 0, wz * 19.5)
        cyl(f'array_{side}_{k}_gimbal', 3.0, 1.6, (0, 0, 0), 'y', TRUSS, parent=pivot, verts=12)
        # photovoltaic radiator, a small white panel beside each module
        box(f'pv_radiator_{side}_{k}', (3.5, 0.08, 13.0), (6.0 + 3.5, sgn * (y - 4.5), TRUSS_Z - 7.0), RADIATOR)

# ------------------------------------------------------------------ export
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_materials='EXPORT',
)
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
