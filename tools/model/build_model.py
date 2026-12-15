"""Quaternius Universal Base Characters(CC0)의 남자 모델을 쭉쌤 캐릭터로 다듬어 GLB로 내보낸다.

실행 (레포 루트에서):
    blender -b -P tools/model/build_model.py

입력: tools/model/source/Superhero_Male_FullBody.gltf (원본 그대로, 라이선스는 source/License_Standard.txt)
     텍스처 PNG는 레포에 넣지 않았다. 읽을 때 텍스처가 없다는 오류가 나오지만 쓰지 않으므로 무시해도 된다.
출력: frontend/public/models/jjuksaem.glb

하는 일
1. 텍스처와 머티리얼을 버리고 흰색 하나로 (프론트에서 색을 정한다)
2. 근육 굴곡을 부드럽게 (몸통·팔·다리만, 얼굴·손·발은 그대로)
3. 어깨·팔·가슴·목을 안쪽으로 줄여 보통 체형에 가깝게
4. 뼈대와 가중치는 그대로 두고 GLB로 내보내기
"""
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "tools/model/source/Superhero_Male_FullBody.gltf")
OUT = os.path.join(ROOT, "frontend/public/models/jjuksaem.glb")

# 부위별로 얼마나 다듬을지. 값은 스크린샷을 보며 정했다.
#   smooth: 굴곡을 펴는 정도 (반복 횟수), shrink: 법선 반대로 미는 거리(m)
SMOOTH_BONES = {
    "spine_01": 1.0, "spine_02": 1.0, "spine_03": 1.0, "pelvis": 0.7,
    "clavicle_l": 1.0, "clavicle_r": 1.0, "neck_01": 0.8,
    "upperarm_l": 1.0, "upperarm_r": 1.0, "lowerarm_l": 0.8, "lowerarm_r": 0.8,
    "thigh_l": 0.8, "thigh_r": 0.8, "calf_l": 0.7, "calf_r": 0.7,
}
SHRINK_BONES = {
    "clavicle_l": 0.018, "clavicle_r": 0.018, "neck_01": 0.012,
    "spine_03": 0.012, "spine_02": 0.006,
    "upperarm_l": 0.014, "upperarm_r": 0.014, "lowerarm_l": 0.008, "lowerarm_r": 0.008,
    "thigh_l": 0.006, "thigh_r": 0.006, "calf_l": 0.004, "calf_r": 0.004,
}


def log(*a):
    print("[build_model]", *a, file=sys.stderr)


def weight_map(obj, table):
    """뼈 이름별 계수 × 그 뼈의 가중치를 정점마다 더한 값."""
    idx = {vg.index: table[vg.name] for vg in obj.vertex_groups if vg.name in table}
    out = []
    for v in obj.data.vertices:
        out.append(sum(g.weight * idx[g.group] for g in v.groups if g.group in idx))
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)

    # 원본에 뼈대와 상관없는 구(Icosphere)가 하나 들어 있어 지운다
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    body = next(o for o in meshes if o.name.startswith("SuperHero_Male"))
    log("meshes", [o.name for o in meshes])

    # 1. 머티리얼 정리: 몸·눈썹·눈에 이름만 다른 단색 머티리얼
    for o in meshes:
        name = "Body" if o == body else ("Eyes" if o.name.startswith("Eyes") else "Brows")
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = {
            "Body": (0.95, 0.96, 1.0, 1), "Eyes": (0.12, 0.13, 0.2, 1), "Brows": (0.55, 0.58, 0.7, 1)}[name]
        bsdf.inputs["Roughness"].default_value = 0.7
        o.data.materials.clear()
        o.data.materials.append(mat)
        # 추가 UV는 쓰지 않으니 지운다. 원본 정점 색은 내보내지 않는다 (export_colors=False).
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)

    # 2~3. 몸 다듬기: 가중치로 정점 그룹을 만들고, 모디파이어를 아마추어보다 앞에 두고 적용
    bpy.context.view_layer.objects.active = body
    # 원본은 UV 경계에서 정점이 나뉘어 있어, 그대로 다듬으면 경계가 벌어진다. 같은 위치의 정점을 합친다.
    for o in bpy.context.scene.objects:
        o.select_set(o == body)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.object.mode_set(mode="OBJECT")
    log("body verts after merge", len(body.data.vertices))
    smooth_w = weight_map(body, SMOOTH_BONES)
    shrink_w = weight_map(body, SHRINK_BONES)
    max_shrink = max(SHRINK_BONES.values())

    g_smooth = body.vertex_groups.new(name="_smooth")
    g_shrink = body.vertex_groups.new(name="_shrink")
    for i, w in enumerate(smooth_w):
        if w > 0:
            g_smooth.add([i], min(1.0, w), "REPLACE")
    for i, w in enumerate(shrink_w):
        if w > 0:
            g_shrink.add([i], min(1.0, w / max_shrink), "REPLACE")

    disp = body.modifiers.new("shrink", "DISPLACE")
    disp.direction = "NORMAL"
    disp.mid_level = 0.0
    disp.strength = -max_shrink
    disp.vertex_group = "_shrink"

    sm2 = body.modifiers.new("soften", "SMOOTH")
    sm2.factor = 0.5
    sm2.iterations = 5
    sm2.vertex_group = "_smooth"

    for name in ("shrink", "soften"):
        while body.modifiers.find(name) > 0:
            bpy.ops.object.modifier_move_up(modifier=name)
        bpy.ops.object.modifier_apply(modifier=name)
    for name in ("_smooth", "_shrink"):
        body.vertex_groups.remove(body.vertex_groups[name])

    for p in body.data.polygons:
        p.use_smooth = True

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_skins=True, export_animations=False,
        export_morph=False, export_texcoords=False, export_colors=False, export_tangents=False,
        export_image_format="NONE", export_yup=True)
    log("wrote", OUT, os.path.getsize(OUT), "bytes")


main()
