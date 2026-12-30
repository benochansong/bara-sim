import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
try{
const load=path=>server.ssrLoadModule('/src/'+path+'.ts')
const {Physics,ready}=await load('core/physics/Physics')
await ready
const {experiment}=await load('core/physics/experiments')
const {blank,make,schema,joints,shapes,bodies}=await load('core/project/model')
function simulate(objects,steps,apply=()=>{}){
const p=schema.parse(JSON.parse(JSON.stringify({...blank(),objects}))),ph=new Physics(p)
try{apply(ph);for(let i=0;i<steps;i++)ph.step(1/60,true)
return objects.map(o=>ph.sample(o.id))}finally{ph.free()}}
const drop=simulate(experiment(0),30)[0];assert(Math.abs(drop['Y m']-3.774)<.03)
const hit=simulate(experiment(0),70)[0];assert(hit.Collisions>0&&Math.abs(hit['First hit s']-.958)<.04)
const [a,b]=simulate(experiment(3),65);assert(a['Momentum X kg m/s']<0&&Math.abs(a['Momentum X kg m/s']+b['Momentum X kg m/s'])<.01)
const [c,d]=simulate(experiment(1),65);assert(Math.abs(c['Momentum X kg m/s']+d['Momentum X kg m/s']+2)<.05)
function applied(mass,mode){let o=make('Box');Object.assign(o.physics,{mass,gravityScale:0,force:[10,0,0],torque:[0,0,1]});return simulate([o],60,ph=>ph.apply(o.id,mode))[0]}
assert(Math.abs(applied(2,'Force')['Speed m/s']-5)<.02)
assert(Math.abs(applied(1,'Impulse')['Speed m/s']-10)<.02)
assert(applied(1,'Torque impulse')['Angular rad/s']>1)
let rotor=experiment(4);assert(simulate(rotor,30,ph=>ph.apply(rotor[0].id,'Torque'))[0]['Angular rad/s']>1)
const ramp=experiment(2),slide=simulate(ramp,45)[0];ramp[0].physics.friction=2;assert(simulate(ramp,45)[0]['X m']<slide['X m'])
for(const joint of joints){const pair=experiment(4);pair[0].physics.joint=joint;simulate(pair,3,ph=>assert.equal(ph.world.impulseJoints.len(),1))}
for(const shape of shapes){const o=make('Box');o.physics.shape=shape;simulate([o],2)}
for(const body of bodies){const o=make('Box',[0,5,0]);o.physics.body=body;o.physics.velocity=[1,0,0];const x=simulate([o],30)[0]['X m'];assert(Math.abs(x-(body==='Static'?0:.5))<.03)}
console.log('Physics OK',drop['Y m'],hit['First hit s'],a['Momentum X kg m/s'])
}finally{await server.close()}
