import {Group,type Object3D} from 'three'
import {mesh,box,cyl,steel,dark} from '../rendering/parts'
import type {Item} from '../project/model'
import type {Session} from './session'
export function coupledModel(o:Item){
 const g=new Group(),role=o.coupled!.role,blue='#2885aa',orange='#e39141',mint='#21cfba'
 mesh(g,box(1.85,.14,1.35),0,.07,0,dark)
 if(['Motor','Pump','Gear','Cylinder'].includes(role)){
 const m=mesh(g,cyl(.49,1.24),0,.74,0,role==='Pump'?mint:blue);m.rotation.z=Math.PI/2
 for(let j=0;j<7;j++)mesh(g,cyl(.53,.045),j*.16-.5,.74,0,steel).rotation.z=Math.PI/2
 mesh(g,cyl(.17,1.9),0,.74,0,steel).rotation.z=Math.PI/2
 mesh(g,box(.08,.52,.09),.88,.74,0,orange,'coupledShaft')
 if(role==='Pump')mesh(g,cyl(.18,.58),.4,1.39,0,mint)
 }else if(role==='Beam')mesh(g,box(1.7,.3,.4),0,.4,0,orange,'stretch')
 else if(role==='Tank')mesh(g,cyl(.61,1.55),0,.92,0,steel)
 else if(role==='Exchanger'||role==='Heater'){
 for(let j=0;j<6;j++)mesh(g,cyl(.082,1.5),0,.3+j*.19,0,j%2?orange:blue).rotation.z=Math.PI/2
 for(const x of [-.72,.72])mesh(g,box(.13,1.31,.46),x,.79,0,steel)
 }else{
 mesh(g,box(1.35,1.48,.82),0,.89,0,steel)
 mesh(g,box(1.06,.49,.06),0,1.15,.43,dark)
 for(let i=0;i<3;i++)mesh(g,cyl(.085,.06),-.38+i*.38,.57,.44,i?mint:orange).rotation.x=Math.PI/2
 }
 return g
}
export function paint(u:Session,nodes:Map<string,Object3D>){
 const frame=u.frames[u.replay]
 for(const o of u.p.objects){
 const n=nodes.get(o.id),s=u.kernel.states.get(o.id)
 if(!n)continue
 if(s&&o.coupled){
 const a=n.getObjectByName('coupledShaft'),b=n.getObjectByName('stretch')
 if(a)a.rotation.x=s.angle??0
 if(b)b.scale.x=s.length/o.coupled.lengthM
 }
 const v=frame?.poses[o.id]
 if(v){n.position.fromArray(v);n.quaternion.fromArray(v,3);n.scale.fromArray(v,7)}
 }
}
