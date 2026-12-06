"""The Bauhaus Glasshouse → Blender

Imports every point cloud (.ply) in FurnitureMuseum/exports and turns it into
real, coloured points you can render.

How to run (Blender 4.x):
  Scripting tab → Open → choose this file → Run Script (▶)

What it does
  * Glasshouse_scan_*.ply  → the whole glasshouse at the world origin
  * M###_*.ply             → single pieces, lined up beside the glasshouse
  * every cloud gets a Geometry Nodes modifier (Mesh to Points) and a material
    that uses the colours from the website (attribute "Col")
  * dark world, camera looking down the nave, Cycles ready to render
"""
import bpy
import glob
import os

POINT_RADIUS = 0.006          # metres – make bigger for a softer look
GLOW = 0.6                    # 0 = plain colour, 1 = glowing points

# ---------- where the exports are ----------
candidates = []
try:
    here = os.path.dirname(os.path.abspath(__file__))
    candidates.append(os.path.join(here, "..", "exports"))
except NameError:
    pass
try:
    txt = bpy.context.space_data.text
    if txt and txt.filepath:
        candidates.append(os.path.join(os.path.dirname(bpy.path.abspath(txt.filepath)), "..", "exports"))
except Exception:
    pass
candidates.append(os.path.expanduser("~/Desktop/untitled folder/FurnitureMuseum/exports"))
EXPORTS = next((os.path.normpath(c) for c in candidates if os.path.isdir(c)), None)
if not EXPORTS:
    raise SystemExit("Could not find the FurnitureMuseum/exports folder")
files = sorted(glob.glob(os.path.join(EXPORTS, "*.ply")))
if not files:
    raise SystemExit("No .ply files in " + EXPORTS + " – export a point cloud from the website first")
print("Importing", len(files), "point clouds from", EXPORTS)

# ---------- a collection to keep things tidy ----------
coll = bpy.data.collections.get("Bauhaus Glasshouse")
if coll:
    for ob in list(coll.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
else:
    coll = bpy.data.collections.new("Bauhaus Glasshouse")
    bpy.context.scene.collection.children.link(coll)
for name in ("Cube", "Light", "Camera"):           # clear the default scene
    ob = bpy.data.objects.get(name)
    if ob and name == "Cube":
        bpy.data.objects.remove(ob, do_unlink=True)

# ---------- material that reads the point colours ----------
def point_material():
    mat = bpy.data.materials.get("GH_Points") or bpy.data.materials.new("GH_Points")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"; attr.attribute_type = "GEOMETRY"; attr.location = (-500, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled"); bsdf.location = (-200, 100)
    emit = nt.nodes.new("ShaderNodeEmission"); emit.location = (-200, -200); emit.inputs["Strength"].default_value = 1.5
    mix = nt.nodes.new("ShaderNodeMixShader"); mix.location = (100, 0); mix.inputs[0].default_value = GLOW
    out = nt.nodes.new("ShaderNodeOutputMaterial"); out.location = (300, 0)
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(attr.outputs["Color"], emit.inputs["Color"])
    nt.links.new(bsdf.outputs[0], mix.inputs[1])
    nt.links.new(emit.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mat

def points_nodes(mat):
    ng = bpy.data.node_groups.get("GH_MeshToPoints")
    if ng:
        return ng
    ng = bpy.data.node_groups.new("GH_MeshToPoints", "GeometryNodeTree")
    if hasattr(ng, "interface"):   # Blender 4.x
        ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
        ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    else:                          # Blender 3.x
        ng.inputs.new("NodeSocketGeometry", "Geometry"); ng.outputs.new("NodeSocketGeometry", "Geometry")
    gi = ng.nodes.new("NodeGroupInput"); gi.location = (-400, 0)
    m2p = ng.nodes.new("GeometryNodeMeshToPoints"); m2p.location = (-150, 0); m2p.inputs["Radius"].default_value = POINT_RADIUS
    sm = ng.nodes.new("GeometryNodeSetMaterial"); sm.location = (80, 0); sm.inputs["Material"].default_value = mat
    go = ng.nodes.new("NodeGroupOutput"); go.location = (300, 0)
    ng.links.new(gi.outputs[0], m2p.inputs["Mesh"])
    ng.links.new(m2p.outputs["Points"], sm.inputs["Geometry"])
    ng.links.new(sm.outputs["Geometry"], go.inputs[0])
    return ng

def import_ply(path):
    before = set(bpy.data.objects)
    if hasattr(bpy.ops.wm, "ply_import"):
        bpy.ops.wm.ply_import(filepath=path)
    else:
        bpy.ops.import_mesh.ply(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    return new[0] if new else None

mat = point_material()
ng = points_nodes(mat)
side = 0
for path in files:
    ob = import_ply(path)
    if not ob:
        continue
    for c in ob.users_collection:
        c.objects.unlink(ob)
    coll.objects.link(ob)
    base = os.path.splitext(os.path.basename(path))[0]
    ob.name = base
    # the colour attribute may be called Col or Color depending on Blender version
    if ob.type == "MESH":
        names = [a.name for a in ob.data.color_attributes]
        if names and "Col" not in names:
            ob.data.color_attributes[0].name = "Col"
    mod = ob.modifiers.new("Points", "NODES"); mod.node_group = ng
    if not base.startswith("Glasshouse"):
        ob.location = (20 + side * 2.2, 3, 0)     # single pieces in a row beside the glasshouse
        side += 1
    print("  +", base, len(ob.data.vertices), "points")

# ---------- world, camera, render ----------
scene = bpy.context.scene
world = scene.world or bpy.data.worlds.new("World"); scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.01, 0.012, 0.018, 1); bg.inputs[1].default_value = 1.0
cam = bpy.data.objects.get("GH_Camera")
if not cam:
    cam = bpy.data.objects.new("GH_Camera", bpy.data.cameras.new("GH_Camera")); coll.objects.link(cam)
cam.location = (0, 1.0, 2.0)               # standing at the entrance, looking down the nave (+Y)
cam.rotation_euler = (1.50, 0, 0)
cam.data.lens = 24
scene.camera = cam
scene.render.engine = "CYCLES"
try:
    scene.cycles.samples = 64
except Exception:
    pass

# show the colours in the viewport
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        for sp in area.spaces:
            if sp.type == "VIEW_3D":
                sp.shading.type = "MATERIAL"
                sp.clip_end = 2000
print("Done – press Numpad 0 to look through the camera, F12 to render.")
