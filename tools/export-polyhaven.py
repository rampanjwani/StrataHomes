import bpy
import csv
import json
import os
import re
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POLY_DIR = os.path.join(ROOT, "originals", "candidates", "Poly Haven")
CSV_PATH = os.path.join(ROOT, "originals", "candidates", "Poly Haven inventory.csv")
OUT_DIR = os.path.join(ROOT, "public", "library", "furniture")
STATS_PATH = os.environ.get("STATS_OUT") or os.path.join(ROOT, "tools", "furniture-export-stats.json")
os.makedirs(OUT_DIR, exist_ok=True)


def clamp_images(max_dim=1024):
    for img in bpy.data.images:
        if img.source not in ("FILE", "GENERATED") or not img.has_data:
            continue
        w, h = img.size[0], img.size[1]
        if w > max_dim or h > max_dim:
            scale = max_dim / max(w, h)
            try:
                img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
            except Exception:
                pass


def measure_scene():
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    tris = 0
    bb_min = Vector((1e9, 1e9, 1e9))
    bb_max = Vector((-1e9, -1e9, -1e9))
    deps = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        ev = o.evaluated_get(deps)
        try:
            me = ev.to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            ev.to_mesh_clear()
        except Exception:
            tris += len(o.data.polygons) * 2
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            bb_min.x = min(bb_min.x, wc.x)
            bb_min.y = min(bb_min.y, wc.y)
            bb_min.z = min(bb_min.z, wc.z)
            bb_max.x = max(bb_max.x, wc.x)
            bb_max.y = max(bb_max.y, wc.y)
            bb_max.z = max(bb_max.z, wc.z)
    if bb_min.x > 1e8:
        bb_min = Vector((0, 0, 0))
        bb_max = Vector((0, 0, 0))
    return {
        "meshes": len(meshes),
        "triangles": int(tris),
        "materials": len([m for m in bpy.data.materials if m and m.users > 0]),
        "images": len([i for i in bpy.data.images if i.size[0] > 0]),
        "size": [round(bb_max.x - bb_min.x, 3), round(bb_max.z - bb_min.z, 3), round(bb_max.y - bb_min.y, 3)],
    }


def main():
    rows = []
    with open(CSV_PATH, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append(row)

    stats = {}
    if os.path.exists(STATS_PATH):
        with open(STATS_PATH, "r", encoding="utf-8") as f:
            stats = json.load(f)

    skip_existing = os.environ.get("SKIP_EXISTING", "1") == "1"
    only = set(x.strip() for x in os.environ.get("ONLY_IDS", "").split(",") if x.strip())

    for idx, row in enumerate(rows, 1):
        aid = row["Asset"]
        if only and aid not in only:
            continue
        folder = os.path.join(POLY_DIR, aid)
        out_glb = os.path.join(OUT_DIR, f"{aid}.glb")
        if skip_existing and os.path.exists(out_glb) and aid in stats:
            continue

        blends = sorted(f for f in os.listdir(folder) if f.endswith(".blend"))
        if not blends:
            print(f"[{idx}/{len(rows)}] MISSING BLEND: {aid}")
            continue
        blend_file = blends[0]
        blend_path = os.path.join(folder, blend_file)

        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.wm.open_mainfile(filepath=blend_path)
        clamp_images(1024)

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
            export_cameras=False,
            export_apply=True,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
        )

        meta = measure_scene()
        meta.update({
            "id": aid,
            "name": re.sub(r"([a-z])([A-Z])", r"\1 \2", aid).replace("_", " ").title(),
            "sourceUrl": row["Source"],
            "resolution": row["Resolution"],
            "localPath": f"originals/candidates/Poly Haven/{aid}/{blend_file}",
            "glbPath": f"library/furniture/{aid}.glb",
            "glbBytes": os.path.getsize(out_glb),
        })
        stats[aid] = meta
        with open(STATS_PATH, "w", encoding="utf-8") as f:
            json.dump(stats, f, indent=2)
        print(f"[{idx}/{len(rows)}] {aid}: {meta['glbBytes']/1024:.0f} KB | {meta['triangles']} tris")

    print("POLYHAVEN_EXPORT_DONE", len(stats))


main()
