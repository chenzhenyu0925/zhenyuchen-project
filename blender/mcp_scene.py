"""The Bauhaus Glasshouse → Blender, sent live through the Blender MCP add-on.

server.py prepends   SPEC = {...}   and runs this inside Blender (execute_blender_code).
kind "piece": the weathered solid (GLB) + its laser-scanned point cloud (PLY) side by side,
              with a bar sculpture of its seven kinds of ageing and a label.
kind "scene": the whole glasshouse as a coloured point cloud.
"""
import bpy, os, math

POINT_RADIUS = 0.006
BARS = [("moss", (0.34, 0.44, 0.23)), ("fungus", (0.72, 0.40, 0.25)), ("rust", (0.54, 0.24, 0.09)), ("mould", (0.30, 0.31, 0.25)),
        ("fade", (0.73, 0.67, 0.58)), ("crack", (0.23, 0.19, 0.16)), ("yellow", (0.84, 0.64, 0.35))]

def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c

def move_to(ob, coll):
    for c in list(ob.users_collection): c.objects.unlink(ob)
    coll.objects.link(ob)

def point_material():
    mat = bpy.data.materials.get("GH_Points")
    if mat: return mat
    mat = bpy.data.materials.new("GH_Points"); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"; attr.attribute_type = "GEOMETRY"
    emit = nt.nodes.new("ShaderNodeEmission"); emit.inputs["Strength"].default_value = 1.2
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled"); mix = nt.nodes.new("ShaderNodeMixShader"); mix.inputs[0].default_value = 0.6
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"]); nt.links.new(attr.outputs["Color"], emit.inputs["Color"])
    nt.links.new(bsdf.outputs[0], mix.inputs[1]); nt.links.new(emit.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mat

def points_nodes():
    ng = bpy.data.node_groups.get("GH_MeshToPoints")
    if ng: return ng
    ng = bpy.data.node_groups.new("GH_MeshToPoints", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    gi = ng.nodes.new("NodeGroupInput"); m2p = ng.nodes.new("GeometryNodeMeshToPoints"); m2p.inputs["Radius"].default_value = POINT_RADIUS
    sm = ng.nodes.new("GeometryNodeSetMaterial"); sm.inputs["Material"].default_value = point_material(); go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(gi.outputs[0], m2p.inputs["Mesh"]); ng.links.new(m2p.outputs["Points"], sm.inputs["Geometry"]); ng.links.new(sm.outputs["Geometry"], go.inputs[0])
    return ng

def import_new(fn):
    before = set(bpy.data.objects); fn(); return [o for o in bpy.data.objects if o not in before]

def import_points(path, coll, name):
    imp = bpy.ops.wm.ply_import if hasattr(bpy.ops.wm, "ply_import") else bpy.ops.import_mesh.ply
    new = import_new(lambda: imp(filepath=path))
    ob = new[0]; move_to(ob, coll); ob.name = name
    if ob.type == "MESH" and ob.data.color_attributes and "Col" not in [a.name for a in ob.data.color_attributes]:
        ob.data.color_attributes[0].name = "Col"
    ob.modifiers.new("Points", "NODES").node_group = points_nodes()
    return ob

def flat_material(name, rgb, emit=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF"); b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = 0.6
    if emit:
        b.inputs["Emission Color"].default_value = (*rgb, 1); b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*rgb, 1); return m

def label(text, loc, coll, size=0.12, name="FM_label"):
    cu = bpy.data.curves.new(name, "FONT"); cu.body = text; cu.size = size; cu.align_x = "LEFT"
    ob = bpy.data.objects.new(name, cu); ob.location = loc; ob.rotation_euler = (math.radians(90), 0, 0); coll.objects.link(ob)
    ob.data.materials.append(flat_material("FM_ink", (0.93, 0.9, 0.84), 0.4)); return ob

def dims(objs):
    xs, ys, zs = [], [], []
    for o in objs:
        if o.type != "MESH": continue
        for c in o.bound_box:
            w = o.matrix_world @ __import__("mathutils").Vector(c); xs.append(w.x); ys.append(w.y); zs.append(w.z)
    return (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)) if xs else (0, 1, 0, 1, 0, 1)

def world_dark():
    sc = bpy.context.scene; w = sc.world or bpy.data.worlds.new("World"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    if bg: bg.inputs[0].default_value = (0.012, 0.014, 0.02, 1)

def camera_at(target, dist):
    cam = bpy.data.objects.get("GH_Camera")
    if not cam:
        cam = bpy.data.objects.new("GH_Camera", bpy.data.cameras.new("GH_Camera")); bpy.context.scene.collection.objects.link(cam)
    import mathutils
    cam.location = mathutils.Vector(target) + mathutils.Vector((dist * 0.55, -dist, dist * 0.45))
    cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler(); cam.data.lens = 40
    bpy.context.scene.camera = cam

def frame_view(objs):
    try:
        for o in bpy.context.view_layer.objects: o.select_set(False)
        for o in objs: o.select_set(True)
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                for sp in area.spaces:
                    if sp.type == "VIEW_3D": sp.shading.type = "MATERIAL"; sp.clip_end = 3000
                with bpy.context.temp_override(area=area, region=[r for r in area.regions if r.type == "WINDOW"][0]):
                    bpy.ops.view3d.view_selected()
    except Exception as e:
        print("view:", e)

root = collection("Bauhaus Glasshouse · MCP"); world_dark()
sc = bpy.context.scene
if SPEC["kind"] == "scene":
    old = bpy.data.objects.get("Glasshouse_scan")
    if old: bpy.data.objects.remove(old, do_unlink=True)
    ob = import_points(SPEC["ply"], root, "Glasshouse_scan"); ob.location = (0, 0, 0)
    camera_at((0, 20, 2), 18); frame_view([ob])
    result = {"status": "ok", "objects": [ob.name], "points": len(ob.data.vertices)}
else:
    m = SPEC["meta"]; pid = SPEC["id"]
    # one sub-collection per piece; re-sending a piece replaces it in place
    name = f"{pid} · {m['name']}"[:60]
    coll = bpy.data.collections.get(name)
    if coll:
        x0 = coll.get("fm_x", 0.0)
        for o in list(coll.objects): bpy.data.objects.remove(o, do_unlink=True)
    else:
        coll = bpy.data.collections.new(name); root.children.link(coll)
        x0 = sc.get("fm_next_x", 0.0); coll["fm_x"] = x0
    made = []
    solid = []
    if SPEC.get("glb") and os.path.isfile(SPEC["glb"]):
        solid = [o for o in import_new(lambda: bpy.ops.import_scene.gltf(filepath=SPEC["glb"]))]
        for o in solid: move_to(o, coll)
        made += solid
    b = dims(solid) if solid else (0, 1, 0, 1, 0, 1)
    w = b[1] - b[0]
    for o in solid:
        if o.parent is None: o.location.x += x0 - b[0]
    pts = import_points(SPEC["ply"], coll, f"{pid}_scan"); made.append(pts)
    pb = dims([pts]); pts.location.x += (x0 + w + 0.5) - pb[0]; pts.location.y += -pb[2] + (b[2] if solid else 0)
    width = w + 0.5 + (pb[1] - pb[0])
    # the seven kinds of ageing as a row of bars in front of the piece
    ag = m.get("aging", {}); bx = x0
    for i, (k, rgb) in enumerate(BARS):
        v = max(0.0, min(1.0, ag.get(k, 0) / 100.0)); h = 0.02 + v * 0.9
        bpy.ops.mesh.primitive_cylinder_add(radius=0.045, depth=h, location=(bx + i * 0.13, b[2] - 0.45, h / 2))
        bar = bpy.context.active_object; bar.name = f"{pid}_age_{k}"; move_to(bar, coll); bar.data.materials.append(flat_material("FM_age_" + k, rgb)); made.append(bar)
    worst = sorted(ag.items(), key=lambda kv: -kv[1])[:3]
    text = f"{pid}  {m['name']}\n{m['designer']} · {m['year']} · Bay {m['hall']}\n{m.get('days', 0)} days of London weather · {m.get('rain', 0)} mm rain\n" + "  ".join(f"{k} {v}%" for k, v in worst)
    made.append(label(text, (x0, b[2] - 0.8, 0.02), coll, 0.09, f"{pid}_label"))
    if not bpy.data.collections.get(name).get("fm_placed"):
        sc["fm_next_x"] = x0 + width + 1.2; coll["fm_placed"] = 1
    world_dark(); camera_at((x0 + width / 2, b[2], 0.6), max(2.5, width * 1.3)); frame_view(made)
    result = {"status": "ok", "collection": name, "objects": [o.name for o in made], "points": len(pts.data.vertices)}
print(result)
