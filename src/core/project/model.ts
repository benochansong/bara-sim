import {z} from 'zod'
export const id=()=>crypto.randomUUID()
export const basic=['Box','Sphere','Cylinder','Cone','Torus','Plane','Capsule'] as const
export const kinds=[...basic] as const
export const n=z.number().min(-1e6).max(1e6),positive=n.min(.001),unit=n.min(0).max(1)
export const vec=z.tuple([n,n,n])
export type V=z.infer<typeof vec>
export const objectSchema=z.object({id:z.uuid(),kind:z.enum(kinds),name:z.string().min(1).max(80),position:vec,rotation:vec.default([0,0,0]),scale:z.tuple([positive,positive,positive]).default([1,1,1]),color:z.string().regex(/^#[a-f0-9]{6}$/i).default('#59a9de'),roughness:unit.default(.4),metalness:unit.default(.3),opacity:unit.default(1),visible:z.boolean().default(true),locked:z.boolean().default(false),group:z.string().default('')})
export type Item=z.infer<typeof objectSchema>
export const view=z.object({eye:vec.default([6,5,8]),target:vec.default([0,1,0]),ortho:z.boolean().default(false),grid:z.boolean().default(true),axis:z.boolean().default(true),snap:z.boolean().default(false),zoom:positive.default(1)})
export function make(kind:Item['kind'],position:V=[0,1,0],options:Partial<Item>={}){return objectSchema.parse({id:id(),kind,name:kind,position,...options})}
export const schema=z.object({version:z.literal(1),id:z.uuid(),name:z.string().trim().min(1).max(80),date:z.number(),view:view.prefault({}),objects:z.array(objectSchema).max(5000).refine(a=>new Set(a.map(o=>o.id)).size===a.length)})
export type Project=z.infer<typeof schema>
export const blank=(name='Untitled')=>schema.parse({version:1,id:id(),name,date:Date.now(),objects:[]})
