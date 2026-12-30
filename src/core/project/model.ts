import {z} from 'zod'
export const id=()=>crypto.randomUUID()
export const objectSchema=z.object({id:z.uuid()})
export const schema=z.object({version:z.literal(1),id:z.uuid(),name:z.string().trim().min(1).max(80),date:z.number(),objects:z.array(objectSchema)})
export type Project=z.infer<typeof schema>
export const blank=(name='Untitled')=>schema.parse({version:1,id:id(),name,date:Date.now(),objects:[]})
