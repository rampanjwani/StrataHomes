import bpy
import math
import os
import re
import sys
import json
from mathutils import Vector

sys.path.append(r"C:\Program Files\Blender Foundation\Blender 5.2\5.2\scripts\addons_core")
from io_scene_fbx import parse_fbx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "library", "houses")
os.makedirs(OUT_DIR, exist_ok=True)


def build_texture_index(search_dirs):
    exact = {}
    norm = {}
    for base in search_dirs:
        if not os.path.exists(base):
            continue
        for dp, _, fns in os.walk(base):
            for fn in fns:
                low = fn.lower()
                if not low.endswith((".jpg", ".jpeg", ".png", ".tga", ".bmp", ".tif", ".tiff", ".webp", ".exr")):
                    continue
                full = os.path.join(dp, fn)
                exact.setdefault(low, full)
                stem = os.path.splitext(low)[0]
                key = re.sub(r"[^a-z0-9]", "", stem)
                norm.setdefault(key, full)
    return exact, norm


EXPLICIT_IMG_MAP = {
    "water bump.jpg": "water-raindrop.jpg",
    "water_bump.jpg": "water-raindrop.jpg",
}


def find_texture(raw_path, exact, norm):
    if not raw_path:
        return None
    clean = raw_path.replace("\\", "/").split("/")[-1]
    clean = re.sub(r"\s*#\d+$", "", clean).strip()
    low = clean.lower()
    if low in EXPLICIT_IMG_MAP and EXPLICIT_IMG_MAP[low] in exact:
        return exact[EXPLICIT_IMG_MAP[low]]
    if low in exact:
        return exact[low]
    stem = os.path.splitext(low)[0]
    key = re.sub(r"[^a-z0-9]", "", stem)
    if key in norm:
        return norm[key]
    for k, v in norm.items():
        if key and (key in k or k in key):
            return v
    return None


def relink_images(search_dirs):
    exact, norm = build_texture_index(search_dirs)
    resolved = 0
    for img in bpy.data.images:
        if img.source != "FILE" or img.packed_file:
            continue
        cur = bpy.path.abspath(img.filepath)
        if os.path.exists(cur):
            continue
        hit = find_texture(img.filepath, exact, norm) or find_texture(img.name, exact, norm)
        if hit:
            img.filepath = hit
            try:
                img.reload()
                resolved += 1
            except Exception:
                pass
    return resolved


def strip_volume_helpers():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.data:
            continue
        mats = [m for m in obj.data.materials if m]
        if not mats:
            continue
        # Remove volume-only atmosphere/portal helper boxes
        is_vol_only = True
        for m in mats:
            if not m.use_nodes or not m.node_tree:
                is_vol_only = False
                break
            out = next((n for n in m.node_tree.nodes if n.type == "OUTPUT_MATERIAL"), None)
            has_surface = bool(out and out.inputs.get("Surface") and out.inputs["Surface"].is_linked)
            has_vol = bool(out and out.inputs.get("Volume") and out.inputs["Volume"].is_linked)
            if has_surface or not has_vol:
                is_vol_only = False
                break
        if is_vol_only or "light_portal" in obj.name.lower():
            removed.append(obj.name)
            bpy.data.objects.remove(obj, do_unlink=True)
    return removed


def batch_particle_emitters():
    batched = 0
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.particle_systems:
            continue
        if obj.hide_viewport or obj.hide_render:
            for m in list(obj.modifiers):
                if m.type == "PARTICLE_SYSTEM":
                    obj.modifiers.remove(m)
            continue
        # Ensure tiny scattered pebbles use base geometry instead of exploding polygon counts
        if "pebble" in obj.name.lower():
            for o in bpy.data.objects:
                if "pebble" in o.name.lower() and o != obj:
                    for mod in o.modifiers:
                        if mod.type == "SUBSURF":
                            mod.levels = 0
                            mod.render_levels = 0
        total_particles = sum(ps.settings.count for ps in obj.particle_systems)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.duplicates_make_real(use_base_parent=False, use_hierarchy=False)
            realized = [o for o in bpy.context.selected_objects if o != obj and o.type == "MESH"]
            # Only join massive scatter sets (>2000 tiny items like pebbles); keep trees/plants instanced!
            if realized and total_particles > 2000:
                bpy.ops.object.select_all(action="DESELECT")
                for o in realized:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = realized[0]
                if len(realized) > 1:
                    bpy.ops.object.join()
                joined = bpy.context.view_layer.objects.active
                joined.name = f"{obj.name}_particles"
            batched += 1
        except Exception as e:
            print("Particle batch skip:", obj.name, e)
        for m in list(obj.modifiers):
            if m.type == "PARTICLE_SYSTEM":
                obj.modifiers.remove(m)
    return batched


def find_first_tex_node(node, visited=None):
    if visited is None:
        visited = set()
    if node in visited:
        return None
    visited.add(node)
    if node.type == "TEX_IMAGE" and node.image:
        return node
    for inp in node.inputs:
        if inp.is_linked:
            res = find_first_tex_node(inp.links[0].from_node, visited)
            if res:
                return res
    return None


def collect_upstream(node, types, visited=None):
    if visited is None:
        visited = set()
    if node in visited:
        return []
    visited.add(node)
    out = []
    if node.type in types:
        out.append(node)
    for inp in node.inputs:
        if inp.is_linked:
            out.extend(collect_upstream(inp.links[0].from_node, types, visited))
    return out


def convert_legacy_cycles_materials():
    converted = 0
    for mat in bpy.data.materials:
        if not mat or not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        nodes = nt.nodes
        links = nt.links
        out_node = next((n for n in nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
        if not out_node:
            out_node = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not out_node or not out_node.inputs["Surface"].is_linked:
            continue

        surf_from = out_node.inputs["Surface"].links[0].from_node
        has_principled = any(n.type == "BSDF_PRINCIPLED" for n in nodes)

        # Fix architectural Glass / Light Path Mix shaders even if Principled wasn't used
        if has_principled:
            continue

        shaders = collect_upstream(
            surf_from,
            {"BSDF_DIFFUSE", "BSDF_GLOSSY", "BSDF_GLASS", "BSDF_TRANSPARENT", "BSDF_TRANSLUCENT", "EMISSION"},
        )
        bumps = collect_upstream(surf_from, {"BUMP", "NORMAL_MAP"})

        p = nodes.new("ShaderNodeBsdfPrincipled")
        p.location = (out_node.location.x - 280, out_node.location.y)

        diff = next((s for s in shaders if s.type == "BSDF_DIFFUSE"), None)
        gloss = next((s for s in shaders if s.type == "BSDF_GLOSSY"), None)
        glass = next((s for s in shaders if s.type == "BSDF_GLASS"), None)
        transp = next((s for s in shaders if s.type == "BSDF_TRANSPARENT"), None)
        emis = next((s for s in shaders if s.type == "EMISSION"), None)

        # Base color & diffuse/glossy texture link
        if diff:
            col_in = diff.inputs["Color"]
            if col_in.is_linked:
                links.new(col_in.links[0].from_socket, p.inputs["Base Color"])
            else:
                p.inputs["Base Color"].default_value = tuple(col_in.default_value)
            rough = diff.inputs["Roughness"].default_value
            p.inputs["Roughness"].default_value = max(0.35, rough) if not gloss else 0.55

        if gloss and not diff and not glass:
            col_in = gloss.inputs["Color"]
            if col_in.is_linked:
                links.new(col_in.links[0].from_socket, p.inputs["Base Color"])
            else:
                p.inputs["Base Color"].default_value = tuple(col_in.default_value)
            p.inputs["Roughness"].default_value = max(0.04, gloss.inputs["Roughness"].default_value)
            p.inputs["Metallic"].default_value = 0.88 if ("chrome" in mat.name.lower() or "metal" in mat.name.lower() or "steel" in mat.name.lower() or "inox" in mat.name.lower()) else 0.45
        elif gloss and diff:
            r = gloss.inputs["Roughness"].default_value
            if "chrome" in mat.name.lower() or "metal" in mat.name.lower() or "steel" in mat.name.lower() or "inox" in mat.name.lower():
                p.inputs["Metallic"].default_value = 0.85
                p.inputs["Roughness"].default_value = max(0.06, min(0.35, r))
            elif "glossy" in mat.name.lower() or "polished" in mat.name.lower() or "marble" in mat.name.lower() or "onyx" in mat.name.lower() or "floor" in mat.name.lower():
                p.inputs["Roughness"].default_value = max(0.08, min(0.35, r + 0.08))
            else:
                p.inputs["Roughness"].default_value = max(0.18, min(0.68, r + 0.22))

        if glass:
            col_in = glass.inputs["Color"]
            if col_in.is_linked:
                links.new(col_in.links[0].from_socket, p.inputs["Base Color"])
            else:
                p.inputs["Base Color"].default_value = tuple(col_in.default_value)
            p.inputs["Roughness"].default_value = max(0.02, min(0.18, glass.inputs["Roughness"].default_value))
            p.inputs["IOR"].default_value = glass.inputs["IOR"].default_value
            if "Transmission Weight" in p.inputs:
                p.inputs["Transmission Weight"].default_value = 0.92
            p.inputs["Alpha"].default_value = 0.26
            mat.blend_method = "BLEND"

        if transp and not glass and not diff and not emis:
            p.inputs["Alpha"].default_value = 0.15
            mat.blend_method = "BLEND"
        elif transp and diff:
            # Cutout leaves / lace curtains
            tex = find_first_tex_node(diff)
            if tex and "Alpha" in tex.outputs:
                links.new(tex.outputs["Alpha"], p.inputs["Alpha"])
            else:
                p.inputs["Alpha"].default_value = 0.55
            mat.blend_method = "BLEND"

        if emis:
            ec = emis.inputs["Color"]
            if ec.is_linked:
                links.new(ec.links[0].from_socket, p.inputs["Emission Color"])
            else:
                p.inputs["Emission Color"].default_value = tuple(ec.default_value)
            p.inputs["Emission Strength"].default_value = min(4.0, emis.inputs["Strength"].default_value)
            if transp:
                tex = find_first_tex_node(emis)
                if tex and "Alpha" in tex.outputs:
                    links.new(tex.outputs["Alpha"], p.inputs["Alpha"])
                    mat.blend_method = "BLEND"

        # Preserve bump / normal link
        for b in bumps:
            if b.type == "BUMP":
                nb = nodes.new("ShaderNodeBump")
                nb.inputs["Strength"].default_value = min(0.45, b.inputs["Strength"].default_value)
                if b.inputs["Height"].is_linked:
                    links.new(b.inputs["Height"].links[0].from_socket, nb.inputs["Height"])
                links.new(nb.outputs["Normal"], p.inputs["Normal"])
                break
            elif b.type == "NORMAL_MAP":
                nm = nodes.new("ShaderNodeNormalMap")
                nm.inputs["Strength"].default_value = b.inputs["Strength"].default_value
                if b.inputs["Color"].is_linked:
                    links.new(b.inputs["Color"].links[0].from_socket, nm.inputs["Color"])
                links.new(nm.outputs["Normal"], p.inputs["Normal"])
                break

        links.new(p.outputs["BSDF"], out_node.inputs["Surface"])
        converted += 1
    return converted


def patch_fbx_vray_links(fbx_path, search_dirs):
    exact, norm = build_texture_index(search_dirs)
    root_elem, _ = parse_fbx.parse(fbx_path)
    objs = {}
    conns = []
    for e in root_elem.elems:
        if e.id == b"Objects":
            for sub in e.elems:
                if sub.id in (b"Material", b"Texture", b"Video"):
                    uid = sub.props[0]
                    name = sub.props[1].split(b"\x00")[0].decode("utf-8", "ignore")
                    extra = {}
                    for p in sub.elems:
                        if p.id in (b"FileName", b"RelativeFilename"):
                            extra[p.id.decode()] = p.props[0].decode("utf-8", "ignore")
                    objs[uid] = {"kind": sub.id.decode(), "name": name, "extra": extra}
        elif e.id == b"Connections":
            for c in e.elems:
                if len(c.props) >= 3:
                    conns.append((c.props[1], c.props[2], c.props[3].decode("utf-8", "ignore") if len(c.props) > 3 else ""))

    tex_to_file = {}
    for src, dst, _ in conns:
        if src in objs and dst in objs and objs[src]["kind"] == "Video" and objs[dst]["kind"] == "Texture":
            tex_to_file[dst] = objs[src]["extra"]

    mat_links = {}
    for src, dst, prop in conns:
        if src in objs and dst in objs and objs[src]["kind"] == "Texture" and objs[dst]["kind"] == "Material":
            tinfo = {**objs[src]["extra"], **tex_to_file.get(src, {})}
            mat_links.setdefault(objs[dst]["name"], []).append((prop, tinfo))

    loaded_imgs = {}
    for img in bpy.data.images:
        if img.filepath:
            loaded_imgs[os.path.basename(img.filepath).lower()] = img

    def get_img(tinfo, colorspace="sRGB"):
        fn = tinfo.get("FileName") or tinfo.get("RelativeFilename") or ""
        hit = find_texture(fn, exact, norm)
        if not hit:
            b = os.path.basename(fn.replace("\\", "/")).lower()
            if b in loaded_imgs:
                return loaded_imgs[b]
            return None
        key = (hit, colorspace)
        if key not in loaded_imgs:
            img = bpy.data.images.load(hit, check_existing=True)
            img.colorspace_settings.name = colorspace
            loaded_imgs[key] = img
        return loaded_imgs[key]

    wired = 0
    for mat in bpy.data.materials:
        if not mat or not mat.use_nodes or not mat.node_tree:
            continue
        p = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not p:
            continue
        nt = mat.node_tree
        nodes = nt.nodes
        links = nt.links

        mname = mat.name.lower()
        if any(w in mname for w in ("glass", "mirror", "window", "glaz", "water", "pool")):
            if "mirror" in mname:
                p.inputs["Metallic"].default_value = 0.96
                p.inputs["Roughness"].default_value = 0.03
            elif "water" in mname or "pool" in mname:
                p.inputs["Base Color"].default_value = (0.12, 0.42, 0.48, 1.0)
                p.inputs["Roughness"].default_value = 0.05
                if "Transmission Weight" in p.inputs:
                    p.inputs["Transmission Weight"].default_value = 0.85
                p.inputs["Alpha"].default_value = 0.65
                mat.blend_method = "BLEND"
            else:
                p.inputs["Base Color"].default_value = (0.78, 0.89, 0.95, 1.0)
                p.inputs["Roughness"].default_value = 0.04
                if "Transmission Weight" in p.inputs:
                    p.inputs["Transmission Weight"].default_value = 0.92
                p.inputs["Alpha"].default_value = 0.25
                mat.blend_method = "BLEND"

        entries = mat_links.get(mat.name, [])
        seen_slots = set()
        for prop, tinfo in entries:
            pl = prop.lower()
            if "diffuse" in pl and "diff" not in seen_slots and not p.inputs["Base Color"].is_linked:
                img = get_img(tinfo, "sRGB")
                if img:
                    tx = nodes.new("ShaderNodeTexImage")
                    tx.image = img
                    links.new(tx.outputs["Color"], p.inputs["Base Color"])
                    seen_slots.add("diff")
                    wired += 1
            elif "bump" in pl and "bump" not in seen_slots and not p.inputs["Normal"].is_linked:
                img = get_img(tinfo, "Non-Color")
                if img:
                    tx = nodes.new("ShaderNodeTexImage")
                    tx.image = img
                    bmp = nodes.new("ShaderNodeBump")
                    bmp.inputs["Strength"].default_value = 0.24
                    links.new(tx.outputs["Color"], bmp.inputs["Height"])
                    links.new(bmp.outputs["Normal"], p.inputs["Normal"])
                    seen_slots.add("bump")
                    wired += 1
            elif ("gloss" in pl or "rough" in pl) and "rough" not in seen_slots and not p.inputs["Roughness"].is_linked:
                img = get_img(tinfo, "Non-Color")
                if img:
                    tx = nodes.new("ShaderNodeTexImage")
                    tx.image = img
                    inv = nodes.new("ShaderNodeInvert")
                    links.new(tx.outputs["Color"], inv.inputs["Color"])
                    links.new(inv.outputs["Color"], p.inputs["Roughness"])
                    seen_slots.add("rough")
                    wired += 1
    return wired


def clamp_images_max_dim(max_dim=2048):
    resized = 0
    for img in bpy.data.images:
        if img.source not in ("FILE", "GENERATED") or not img.has_data:
            continue
        w, h = img.size[0], img.size[1]
        if w > max_dim or h > max_dim:
            scale = max_dim / max(w, h)
            nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
            try:
                img.scale(nw, nh)
                resized += 1
            except Exception:
                pass
    return resized


def gather_scene_meta():
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    tris = 0
    bb_min = Vector((1e9, 1e9, 1e9))
    bb_max = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        if o.data:
            tris += sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            bb_min.x = min(bb_min.x, wc.x)
            bb_min.y = min(bb_min.y, wc.y)
            bb_min.z = min(bb_min.z, wc.z)
            bb_max.x = max(bb_max.x, wc.x)
            bb_max.y = max(bb_max.y, wc.y)
            bb_max.z = max(bb_max.z, wc.z)

    world_bg = [0.76, 0.84, 0.92]
    if bpy.context.scene.world and bpy.context.scene.world.use_nodes:
        bg = next((n for n in bpy.context.scene.world.node_tree.nodes if n.type == "BACKGROUND"), None)
        if bg:
            world_bg = list(bg.inputs["Color"].default_value)[:3]

    lights = [
        {
            "name": o.name,
            "type": o.data.type,
            "energy": round(o.data.energy, 3),
            "color": [round(c, 3) for c in o.data.color],
        }
        for o in bpy.data.objects
        if o.type == "LIGHT"
    ]
    cameras = [o.name for o in bpy.data.objects if o.type == "CAMERA"]
    return {
        "meshes": len(meshes),
        "triangles": int(tris),
        "materials": len(bpy.data.materials),
        "images": len([i for i in bpy.data.images if i.size[0] > 0]),
        "lights": lights,
        "cameras": cameras,
        "worldBg": [round(c, 3) for c in world_bg],
        "blenderSize": [round(bb_max.x - bb_min.x, 2), round(bb_max.z - bb_min.z, 2), round(bb_max.y - bb_min.y, 2)],
    }


JOBS = [
    {
        "slug": "modern-modular-house-15",
        "kind": "blend",
        "input": os.path.join(ROOT, r"_staging\modular15_blender\Modern Modular house 15.blend"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\modular15_exports\textures")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": False,
    },
    {
        "slug": "house-fully-furnished",
        "kind": "glb",
        "input": os.path.join(ROOT, r"originals\house_fully_furnished.glb"),
        "tex_dirs": [],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "american-house",
        "kind": "glb",
        "input": os.path.join(ROOT, r"originals\candidates\american_house.glb"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\american_house\textures")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "realistic-house-with-interior",
        "kind": "glb",
        "input": os.path.join(ROOT, r"_staging\realistic_house\source\Realistic House (With Interior).glb"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\realistic_house\textures")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "mansion-with-full-interior",
        "kind": "glb",
        "input": os.path.join(ROOT, r"originals\candidates\Mansion with full interior.glb"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\mansion\textures")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "barcelona-pavilion",
        "kind": "blend",
        "input": os.path.join(ROOT, r"_staging\barcelona\3d\pavillon_barcelone_v1.2.blend"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\barcelona\3d\textures")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "simple-2-floor-villa",
        "kind": "fbx",
        "input": os.path.join(ROOT, r"originals\candidates\Sukkar+Villa+fbx.fbx"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\sukkar_vray\Vray Material")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
    {
        "slug": "3d-floor-plan-apartment-flat",
        "kind": "blend",
        "input": os.path.join(ROOT, r"originals\candidates\apartment_3d_floor_plan.blend"),
        "tex_dirs": [os.path.join(ROOT, r"_staging\apt_floorplan_tex\3D_floor_plan_apartment_flat_TEXTURES")],
        "draco": True,
        "max_tex": 2048,
        "apply_modifiers": True,
    },
]

only_slug = os.environ.get("ONLY_SLUG", "").strip()
skip_existing = os.environ.get("SKIP_EXISTING", "").strip() == "1"
stats_path = os.path.join(ROOT, "tools", "house-export-stats.json")
stats = {}
if os.path.exists(stats_path):
    with open(stats_path, "r", encoding="utf-8") as f:
        stats = json.load(f)

for job in JOBS:
    slug = job["slug"]
    if only_slug and slug != only_slug:
        continue
    out_glb = os.path.join(OUT_DIR, f"{slug}.glb")
    if skip_existing and os.path.exists(out_glb) and slug in stats:
        print("=== SKIPPING EXISTING:", slug)
        continue
    print("=== PROCESSING HOUSE:", slug, "===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if job["kind"] == "blend":
        bpy.ops.wm.open_mainfile(filepath=job["input"])
    elif job["kind"] == "glb":
        bpy.ops.import_scene.gltf(filepath=job["input"])
    elif job["kind"] == "fbx":
        bpy.ops.import_scene.fbx(filepath=job["input"])

    if skip_existing and os.path.exists(out_glb):
        print("=== COLLECTING META FOR EXISTING GLB:", slug)
        removed_vol = strip_volume_helpers()
        meta = gather_scene_meta()
        meta.update({
            "relinked": 0,
            "vrayWired": 0,
            "removedVol": removed_vol,
            "batchedParticles": 0,
            "convertedMaterials": 0,
            "resizedImages": 0,
            "glbBytes": os.path.getsize(out_glb),
        })
        stats[slug] = meta
        with open(stats_path, "w", encoding="utf-8") as f:
            json.dump(stats, f, indent=2)
        print(f"DONE {slug} (existing): {meta['glbBytes']/1048576:.2f} MB | tris={meta['triangles']} | lights={len(meta['lights'])} | cams={meta['cameras']}")
        continue

    relinked = relink_images(job["tex_dirs"])
    vray_wired = patch_fbx_vray_links(job["input"], job["tex_dirs"]) if job["kind"] == "fbx" else 0
    removed_vol = strip_volume_helpers()
    batched_particles = batch_particle_emitters()
    mat_conv = convert_legacy_cycles_materials()
    resized = clamp_images_max_dim(job["max_tex"])

    # Convert AREA portal / studio lights so KHR_lights_punctual preserves intensity
    for o in bpy.data.objects:
        if o.type == "LIGHT":
            if o.data.type == "AREA":
                if getattr(o.data, "is_portal", False):
                    bpy.data.objects.remove(o, do_unlink=True)
                    continue
                o.data.type = "POINT"
                o.data.energy *= 0.65

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_image_format="AUTO",
        export_jpeg_quality=88,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_lights=True,
        export_cameras=True,
        export_apply=job["apply_modifiers"],
        export_gpu_instances=True,
        export_draco_mesh_compression_enable=job["draco"],
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    meta = gather_scene_meta()
    meta.update({
        "relinked": relinked,
        "vrayWired": vray_wired,
        "removedVol": removed_vol,
        "batchedParticles": batched_particles,
        "convertedMaterials": mat_conv,
        "resizedImages": resized,
        "glbBytes": os.path.getsize(out_glb),
    })
    stats[slug] = meta
    with open(stats_path, "w", encoding="utf-8") as f:
        json.dump(stats, f, indent=2)
    print(f"DONE {slug}: {meta['glbBytes']/1048576:.2f} MB | tris={meta['triangles']} | lights={len(meta['lights'])} | cams={meta['cameras']}")

print("HOUSE_EXPORT_COMPLETE")
