import bpy,os,sys
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','models')
for k,n in(('boulder_01',1400),('namaqualand_boulder_02',1400),('fern_02',900),('horse_statue_01',9000),('wine_barrel_01',2500),('Lantern_01',3000)):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'{R}/{k}/{k}.gltf')
    ms=[o for o in bpy.data.objects if o.type=='MESH'];t=0
    for o in ms:o.data.calc_loop_triangles();t+=len(o.data.loop_triangles)
    if k=='fern_02':ms.sort(key=lambda o:len(o.data.loop_triangles));[bpy.data.objects.remove(o) for o in ms[1:]];ms=ms[:1];t=len(ms[0].data.loop_triangles);ms[0].location=(0,0,0)
    if t>n:
        for o in ms:
            m=o.modifiers.new('d','DECIMATE');m.ratio=n/t
    bpy.ops.export_scene.gltf(filepath=f'{R}/{k}/{k}_game.glb',export_format='GLB',export_apply=True,export_image_format='AUTO');print('DEC',k,t,'->',min(n,t))
