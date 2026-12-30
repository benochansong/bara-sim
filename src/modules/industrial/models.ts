import * as T from 'three'
import {mesh,box,cyl,disk,steel,amber,dark,ball} from '../../core/rendering/parts'
import {conveyors,tanks,layout} from './catalog'
import {mechanical} from '../mechanical/models'
import {includes} from '../mechanical/catalog'
import type {Item} from '../../core/project/model'
export function path(o:Item,u:number){
const {length:l,height:h}=o.equipment
if(o.kind==='Curved Conveyor'){const r=2*l/Math.PI,a=u*Math.PI/2;return new T.Vector3(r*(Math.sin(a)-.5),h,r*(.5-Math.cos(a)))}
return new T.Vector3(l*(u-.5),h+(o.kind==='Inclined Conveyor'?u*l*.25:0),0)}
function orient(n:T.Object3D,o:Item,u:number){
n.position.copy(path(o,u));n.rotation.y=o.kind==='Curved Conveyor'?-Math.PI*u/2:0;n.rotation.z=o.kind==='Inclined Conveyor'?Math.atan(.25):0}
export function industrial(o:Item){
const k=o.kind,p=o.equipment,{length:l,width:w,height:h}=p
if(k==='Industrial Motor')return mechanical(o)
const root=new T.Group()
if(includes(layout,k)){mesh(root,box(l,.018,w),0,k==='Factory Floor'?-.016:.006,0,k==='Factory Floor'?'#33475b':k==='Aisle'?'#ba892b':'#246b7b');return root}
if(includes(conveyors,k)){
const count=Math.min(60,Math.max(5,Math.ceil(l/.19)))
for(let i=0;i<count;i++){
const s=new T.Group();orient(s,o,(i+.5)/count);root.add(s)
if(k==='Roller Conveyor'||k==='Screw Conveyor'){const roller=mesh(s,disk(.085,w),0,-.09,0,steel,'roller');mesh(roller,box(.025,.02,w),0,.08,0,dark)}
else mesh(s,box(l/count*1.05,.12,w),0,-.07,0,dark)
for(const sign of [-1,1])mesh(s,box(l/count*1.12,.14,.055),0,-.10,sign*w/2)
if(i===0||i===count-1)for(const sign of [-1,1])mesh(root,box(.09,s.position.y,.09),s.position.x,s.position.y/2,s.position.z+sign*w*.4,steel)
const stripe=new T.Group();stripe.name='stripe';stripe.userData.u=i/count;orient(stripe,o,i/count);root.add(stripe)
if(k==='Chain Conveyor'){for(const sign of [-1,1])mesh(stripe,box(.12,.035,.075),0,.02,sign*w*.34,amber)}
else if(i%4===0)mesh(stripe,box(.035,.012,w*.94),0,.008,0,amber)}
if(k==='Screw Conveyor'){const helix=Array.from({length:200},(_,i)=>new T.Vector3(l*(i/199-.5),.13*Math.cos(i*.24),.13*Math.sin(i*.24)))
mesh(root,new T.TubeGeometry(new T.CatmullRomCurve3(helix),200,.035,6),0,h+.12,0,steel,'screw')}}
else if(includes(tanks,k)){
const shell=mesh(root,cyl(w*.65,h*3),0,h*1.5,0);shell.userData.glass=true
const liquid=mesh(root,cyl(w*.62,1),0,0,0,k==='Fuel Storage Tank'?amber:k==='Chemical Storage Tank'?'#73d970':'#139ef7','liquid')
liquid.scale.y=h*3*Math.min(1,p.initial/p.capacity);liquid.position.y=liquid.scale.y/2
for(const y of [.04,h*3])mesh(root,cyl(w*.68,.08),0,y,0,steel)
mesh(root,cyl(.12,.24),0,h*3+.1,0,dark);mesh(root,box(.55,.09,.09),0,h*3+.22,0,p.valve?'#5cda85':'#d14338')
if(k==='Mixing Tank')mesh(root,box(w,.12,.13),0,h,0,steel,'agitator')}
else if(k==='Silo'||k==='Hopper'){mesh(root,cyl(.7,.8,.13),0,1,0);mesh(root,cyl(.7,k==='Silo'?2:.4),0,k==='Silo'?2.4:1.6,0,steel)
for(const x of [-.6,.6])mesh(root,box(.1,1.5,.1),x,.75,0,dark)}
else if(k==='Industrial Pump'||k==='Compressor'||k==='Industrial Fan'){
mesh(root,box(1.45,.15,1),0,.08,0,dark)
mesh(root,disk(.52,.7),0,.69,0);mesh(root,disk(.36,.09),0,.69,.38,steel)
const rotor=new T.Group();rotor.name='impeller';root.add(rotor);rotor.position.set(0,.69,.45)
for(let i=0;i<5;i++){const a=i*2*Math.PI/5;mesh(rotor,box(.32,.085,.06),.18*Math.cos(a),.18*Math.sin(a),0,dark).rotation.z=a}
if(k!=='Industrial Fan')mesh(root,cyl(.135,.5),.2,1.28,0,steel)
if(k==='Compressor')mesh(root,cyl(.26,1.5).rotateZ(Math.PI/2),0,.42,-.55,amber)}
else if(k==='Robotic Arm'){mesh(root,cyl(.47,.6),0,.3,0,dark);const arm=new T.Group();arm.name='arm';root.add(arm);arm.position.y=.6
mesh(arm,box(.3,1.2,.3),.23,.5,0,amber).rotation.z=-.4;mesh(arm,ball(.23),.45,1,0,steel)
mesh(arm,box(1,.24,.24),-.05,1,0,amber);mesh(arm,cyl(.12,.4),-.48,.8,0,dark)}
else{
mesh(root,box(1.5,h,1.2),0,h/2,0)
if(k==='Industrial Container'){for(const side of [-1,1])mesh(root,box(1.5,.6,.08),0,h+.3,side*.57,steel)}
else{mesh(root,box(1.5,.07,1.2),0,h,0,dark)
for(const side of [-1,1])mesh(root,box(.22,1.28,.14),0,h+.64,side*.55,steel)
mesh(root,box(.65,.24,1.34),0,h+1.23,0)
if(k==='Hydraulic Press'||k==='Packaging Machine')mesh(root,box(.6,.19,.8),0,h+.96,0,amber,'press')
if(k==='Sorting Machine')mesh(root,box(.07,.06,1.1),0,h+.45,0,'#ff6050','sensor')
if(k==='Automatic Feeder')mesh(root,cyl(.59,.46,.24),0,h+1.55,0,amber)}}
if(p.cut)root.traverse(n=>{if(n instanceof T.Mesh)n.material.clippingPlanes=[new T.Plane(new T.Vector3(0,0,-1),o.position[2])]})
mesh(root,ball(.065),0,includes(tanks,k)?h*3+.4:h+.14,w*.49,'#829db9','lamp')
return root}
export function display(n:T.Object3D,o:Item,distance:number,angle:number,volume:number,on:boolean,fault:boolean,detect:boolean){
n.traverse(c=>{
const p=o.equipment
switch(c.name){
case 'lamp':case 'sensor':if(c instanceof T.Mesh)c.material.color.set(fault?'#ff3232':detect?'#ffcc21':on?'#38e692':'#647288');break
case 'stripe':orient(c,o,(c.userData.u+distance/p.length%1+1)%1);break
case 'roller':c.rotation.z=-distance/.085;break
case 'screw':c.rotation.x=distance*8;break
case 'liquid':c.scale.y=Math.max(.00001,3*p.height*volume/p.capacity);c.position.y=c.scale.y/2;break
case 'impeller':c.rotation.z=angle;break
case 'agitator':c.rotation.y=angle;break
case 'arm':c.rotation.y=Math.sin(angle*.1);break
case 'press':c.position.y=p.height+.79+.22*Math.cos(angle);break}})}
