import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,ws:false,hmr:false,watch:null}})
try{
const load=name=>server.ssrLoadModule('/src/modules/'+name+'.ts')
const {schema,blank}=await server.ssrLoadModule('/src/core/project/model.ts')
const near=(a,b,t=1e-6)=>assert(Math.abs(a-b)<=t,a+' ≠ '+b)
const core=n=>server.ssrLoadModule('/src/core/cfd/'+n+'.ts')
const {preset,domain}=await core('model'),{calculator,developed,pipeReference}=await core('profiles'),{flow,cfl}=await core('flow'),{mapWall}=await core('mapping'),{trace,integrateFaces,output}=await core('post')
const calc=(rho,v,d,mu)=>calculator(rho,v,d,mu,.02,100,2,340,1,1,1)
near(calc(1000,2,.01,.001).Q,.04);near(calc(1000,2,.01,.001).Q/.01,4);near(calc(1000,.1,.01,.001).Re,1000);near(calc(1.225,20,1,1).dynamic,245);near(calc(1000,2,1,1).hydro,19620)
near(developed(preset(0)).average,.5);near(developed(preset(0)).error,0)
let last=1
for(const ny of [8,16,32,64]){const p=developed({...preset(1),ny});console.log(ny,p.error,p.average,p.maximum);assert.ok(p.error<.27*last);last=p.error;near(p.maximum,1.25,1e-6)}
near(developed({...preset(1),ny:128}).average,5/6,.0002)
const pipe=pipeReference(.005,1,100,.001,1000);near(pipe.Q,.0000245437,1e-10);near(pipe.avg,.3125);near(pipe.peak,.625);near(pipe.Re,3125)
const low=developed({...preset(2),ny:64});near(low.average,.0625,.0001);near(low.maximum,.125,.0001);near(low.Re,625,.2);near(low.network,20,.01)
near(cfl(2,.01,.002),.4)
const {volumes}=await server.ssrLoadModule('/src/core/numerical/mesh.ts');volumes(16,1,.1,0,1).solution.forEach((x,i)=>near(x,(i+.5)/16))
for(const sign of [-1,1]){const r=mapWall([1000,1000,1000],1,.5,7,sign);near(r.force,sign*500);near(r.moment,sign*250);near(r.momentError,0);near(r.forceError,0)}
const {solve}=await server.ssrLoadModule('/src/core/fem/engine.ts');near(solve(mapWall([1,2,3],1,1).fem).reactions[1],-2)
const c=preset(5),f=flow(c);let step
for(let i=0;i<200;i++)step=f.step()
const r=integrateFaces(f,c),{data}=output(f,c);console.log(r);assert.ok(r.Cd>0);near(r.CL,0,1e-4);near(step.imbalance,0,1e-5);assert.ok(Math.min(...data.u)<0)
assert.ok(trace(data,c.nx,c.ny,1,4,f.g.dx,f.g.dy,.01,60).length>20)
for(const o of [{rho:-1},{mu:-1},{L:0},{nx:1e6},{ny:0},{speed:0},{massFlow:1},{dt:-1},{initial:Infinity},{reference:NaN},{dt:10,adaptive:false},{max:1}])assert.throws(()=>flow({...c,...o}).step())
assert.throws(()=>domain({...c,diameter:100}))
console.log('cfd PASS')
}finally{await server.close()}
