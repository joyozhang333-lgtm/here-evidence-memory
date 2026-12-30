"""Timeply visual, procedural geometry only. Blender 5.2, Cycles.
Run from the repository root in a fresh Blender process.
blender --background --factory-startup --threads 3 --python scripts/axis.py -- site/brand 2560 12
"""
import bpy, sys, os
from mathutils import Vector
from math import sin, cos, pi, radians
args=sys.argv[sys.argv.index('--')+1:]
root=args[0]

width=int(args[1]) if len(args)>1 else 2560
samples=int(args[2]) if len(args)>2 else 12
sc=bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
sc.render.engine='CYCLES'
sc.render.threads_mode='FIXED';sc.render.threads=3
sc.cycles.samples=samples;sc.cycles.use_denoising=True
sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=2;sc.cycles.transmission_bounces=5;sc.cycles.transparent_max_bounces=5
sc.cycles.sample_clamp_indirect=3.0
sc.render.resolution_x=width
sc.render.resolution_y=round(width/3.38)
sc.render.resolution_percentage=100
sc.render.image_settings.file_format="WEBP"
sc.render.image_settings.quality=96
sc.render.image_settings.color_mode="RGBA"
sc.render.film_transparent=True
sc.view_settings.view_transform="Standard"
sc.render.filepath=os.path.join(root,'axis.webp')
sc.world.use_nodes=True
world=sc.world.node_tree.nodes.get("Background")
world.inputs['Color'].default_value=(.9,.934,1,1)
world.inputs['Strength'].default_value=.67
def material(name,rgb,metallic,roughness,transmission=0,coat=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get("Principled BSDF")
 for k,v in {'Base Color':(*rgb,1),'Metallic':metallic,'Roughness':roughness,'IOR':1.47,'Coat Weight':coat,'Coat Roughness':.11,'Transmission Weight':transmission}.items():bs.inputs[k].default_value=v
 return m
def point(o,at=(0,0,0)):o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,loc,power,sizex,sizey,tint,target=(0,0,0)):
 l=bpy.data.lights.new(name,type="AREA");l.energy=power;l.shape="RECTANGLE";l.size=sizex;l.size_y=sizey;l.color=tint
 o=bpy.data.objects.new(name,l);sc.collection.objects.link(o);o.location=loc;point(o,target)
def slab(name,loc,rot,t,w,h,rad,mat,rim,edge=.01):
 pts=[]
 for cy,cz,a in [(w/2-rad,h/2-rad,0),(-w/2+rad,h/2-rad,90),(-w/2+rad,-h/2+rad,180),(w/2-rad,-h/2+rad,270)]:
  for k in range(9):
   angle=radians(a+90*k/8);pts.append((cy+rad*cos(angle),cz+rad*sin(angle)))
 n=len(pts);v=[(x,y,z)for x in [-t/2,t/2]for y,z in pts]
 faces=[list(range(n))[::-1],list(range(n,n*2))]
 for i in range(n):
  j=(i+1)%n;faces.append([i,j,n+j,n+i])
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(v,[],faces);mesh.update()
 obj=bpy.data.objects.new(name,mesh);sc.collection.objects.link(obj)
 obj.location=loc;obj.rotation_euler=tuple(radians(r)for r in rot)
 mesh.materials.append(mat);mesh.materials.append(rim)
 for p in mesh.polygons[2:]:p.material_index=1
 mod=obj.modifiers.new("Soft edge","BEVEL");mod.segments=3;mod.width=edge;mod.material=1;mod.limit_method='ANGLE';mod.angle_limit=radians(20);mod.harden_normals=True
 return obj
def camera(loc,scale,at):
 bpy.ops.object.camera_add(location=loc)
 sc.camera=bpy.context.object;point(sc.camera,at);sc.camera.data.type="ORTHO";sc.camera.data.ortho_scale=scale
def sky():
 light("Strip",(-3,-4.3,8),300,11,6,(1,.983,.964))
 light("Rim",(2,3,5),275,10,2.8,(.91,.955,1))
 light("Key",(-6,0,2.4),55,2,5,(1,1,1))
 light("Edge",(7,-2,3),170,3,4,(.87,.94,1))
def draw():
 camera((0,-18,5.6),13.6,(0,0,.15));sky()
 pearl=material("Porcelain",(.74,.768,.808),.20,.25,.14,.33)
 edge=material("Silver",(.67,.72,.79),.39,.25,0,.33)
 blue=material("Blue",(.001,.102,.98),.2,.24,.12,.27)
 be=material("Edge",(.001,.163,1),.11,.19,.04,.28)
 n=113
 for i in range(n):
  u=i/(n-1);x=(u-.5)*10.60 + sum(.175*((i>p)-(i<p)) for p in [20,56,92])
  hot=i in [20,56,92]
  phase=2*pi*u
  y=-.19*cos(phase*1.5)
  z=-.08+.29*sin(phase*1.32-1.07)
  tx=35*sin(phase*1.16-1.05)
  ty=-11*cos(phase*1.22-1.07)
  tz=16+7*sin(phase*1.5-.65)
  t=.045 if not hot else .077
  w=1.62
  h=1.08+.23*cos(phase*1.6-2.1)
  if hot:
   z+=.25;h+=.48;tz+=8;w+=.15
  slab(f"Lamina {i}",(x,y,z),(tx,ty,tz),t,w,h,.114,blue if hot else pearl,be if hot else edge)
draw()
bpy.ops.render.render(write_still=True)
