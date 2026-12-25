# Turns a detailed racket .blend into the light model the badminton page loads.
# Run from the repo root, one racket at a time:
#   /Applications/Blender.app/Contents/MacOS/Blender -b <racket.blend> --python-exit-code 1 \
#     -P scripts/build-racket-models.py -- <id>
#
# Outputs in public/rackets/<id>/:
#   model.glb          one node per part (PARTS), metres, butt at y = 0, front facing +z
#   <paint>.webp       frame and shaft paint, baked from the Blender materials
#   <paint>-surface.webp  G = roughness, B = metalness (only if the paint varies)
import sys
from pathlib import Path

import bpy

RACKET = sys.argv[sys.argv.index("--") + 1]
OUT = Path("public/rackets").resolve() / RACKET
PARTS = {
    "frame": ["Frame"],
    "grommets": ["Grommets", "BottomGrommets", "TopGrommets", "TopBumper"],
    "strings": ["Strings", "StringOuterRuns", "StringKnots", "StringPrint"],
    "shaft": ["Shaft"],
    "cone": ["Cone"],
    "grip": ["Grip", "Grip_Emboss"],
    "cap": ["ButtCap"],
}
# Share of triangles kept; anything unlisted keeps SMALL.
KEEP = {
    "Frame": 0.22, "Grommets": 0.1, "BottomGrommets": 0.3, "TopGrommets": 0.5, "TopBumper": 0.3,
    "Strings": 0.24, "StringOuterRuns": 0.2, "StringKnots": 0.4, "Shaft": 0.2, "Cone": 0.25,
    "Grip": 0.22, "Grip_Emboss": 0.35, "Cone_Label": 0.1,
}
SMALL = 0.5
PAINT = {"Frame": ("frame", 8192, 512), "Shaft": ("shaft", 512, 4096)}


def principled(material):
    return next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def bake(obj, socket_names, path, size, data):
    """Bakes shader inputs (one, or one per RGB channel) into an image over the object's UVs."""
    material = obj.data.materials[0]
    tree = material.node_tree
    shader = principled(material)
    output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output)
    emit = tree.nodes.new("ShaderNodeEmission")
    added = [emit]

    def wire(name, target):
        socket = shader.inputs[name]
        if socket.is_linked:
            tree.links.new(socket.links[0].from_socket, target)
        else:
            target.default_value = socket.default_value

    if len(socket_names) == 1:
        wire(socket_names[0], emit.inputs["Color"])
    else:
        combine = tree.nodes.new("ShaderNodeCombineColor")
        added.append(combine)
        for name, target in zip(socket_names, combine.inputs):
            if name:
                wire(name, target)
            else:
                target.default_value = 1
        tree.links.new(combine.outputs[0], emit.inputs["Color"])

    image = bpy.data.images.new(path.stem, *size, alpha=False)
    image.colorspace_settings.name = "Non-Color" if data else "sRGB"
    target = tree.nodes.new("ShaderNodeTexImage")
    added.append(target)
    target.image = image
    tree.nodes.active = target
    tree.links.new(emit.outputs[0], output.inputs["Surface"])

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="EMIT", margin=8)
    image.file_format = "WEBP"
    image.save(filepath=str(path), quality=88)

    for node in added:
        tree.nodes.remove(node)
    tree.links.new(shader.outputs[0], output.inputs["Surface"])


def bake_paint():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    for name, (stem, w, h) in PAINT.items():
        obj = bpy.data.objects[name]
        shader = principled(obj.data.materials[0])
        bake(obj, ["Base Color"], OUT / f"{stem}.webp", (w, h), False)
        if shader.inputs["Metallic"].is_linked or shader.inputs["Roughness"].is_linked:
            half = (w // 2, h // 2)
            bake(obj, [None, "Roughness", "Metallic"], OUT / f"{stem}-surface.webp", half, True)


def flatten(material):
    """Leaves only constants on the shader: the page adds the baked paint itself."""
    shader = principled(material)
    painted = material.name in ("FramePaint", "ShaftPaint")
    for socket in shader.inputs:
        if not socket.is_linked:
            continue
        for link in list(socket.links):
            material.node_tree.links.remove(link)
        if painted and socket.name == "Base Color":
            socket.default_value = (1, 1, 1, 1)
        elif painted and socket.name in ("Metallic", "Roughness"):
            socket.default_value = 1
        elif painted and socket.name == "Coat Weight":
            socket.default_value = 0.5


def split_stencil():
    """The strings' printed logo is a vertex attribute; make it a material of its own."""
    nylon = bpy.data.materials["StringNylon"]
    ramp = next(n for n in nylon.node_tree.nodes if n.type == "VALTORGB").color_ramp.elements
    plain, ink = tuple(ramp[0].color), tuple(ramp[-1].color)
    printed = nylon.copy()
    printed.name = "StringStencil"
    for material, color in ((nylon, plain), (printed, ink)):
        flatten(material)
        principled(material).inputs["Base Color"].default_value = color
    mesh = bpy.data.objects["Strings"].data
    mesh.materials.append(printed)
    amount = [v.value for v in mesh.attributes["stencil"].data]
    for face in mesh.polygons:
        if sum(amount[v] for v in face.vertices) > 0.5 * len(face.vertices):
            face.material_index = len(mesh.materials) - 1


def thin(obj):
    before = len(obj.data.polygons)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("thin", "DECIMATE")
    mod.ratio = KEEP.get(obj.name, SMALL)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return before, len(obj.data.polygons)


def part_of(name):
    for part, names in PARTS.items():
        if name in names:
            return part
    return "cap" if name.startswith("ButtCap") else "cone" if name.startswith("Cone") else None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    bake_paint()
    split_stencil()
    groups = {}
    for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
        part = part_of(obj.name)
        if not part:
            raise SystemExit(f"{obj.name} belongs to no part")
        groups.setdefault(part, []).append(obj)
        if obj.name not in PAINT:
            while obj.data.uv_layers:
                obj.data.uv_layers.remove(obj.data.uv_layers[0])
    for material in bpy.data.materials:
        if material.users and material.use_nodes and any(n.type == "BSDF_PRINCIPLED" for n in material.node_tree.nodes):
            flatten(material)

    roots = []
    for part, objs in groups.items():
        counts = [thin(o) for o in objs]
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        objs[0].name = part
        roots.append(objs[0])
        print(f"PART {part}: {sum(c[0] for c in counts)} -> {sum(c[1] for c in counts)} faces")

    from io_scene_gltf2.io.exp import meshopt

    meshopt.EXP_FILTER_BITS = 16
    bpy.ops.object.select_all(action="DESELECT")
    for obj in roots:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / "model.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_vertex_color="NONE",
        export_image_format="NONE",
        export_meshopt_compression_enable=True,
        export_meshopt_extension="EXT_meshopt_compression",
    )
    print("EXPORTED", RACKET)


main()
