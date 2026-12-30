import { z } from 'zod'
import { Choice, Check, Num } from './Fields'
export function params<S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
  data: z.infer<z.ZodObject<S>>,
  update: (x: Partial<typeof data>) => void,
) {
  return (keys = Object.keys(schema.shape).join(' ')) =>
    keys.split(' ').map((k) => {
      const v = (data as Record<string, unknown>)[k],
        field = schema.shape[k]
      const f = field instanceof z.ZodDefault ? field.unwrap() : field
      const on = (x: unknown) => {
        const r = z.safeParse(field, x)
        if (r.success) update({ [k]: r.data } as Partial<typeof data>)
      }
      const name = k.replace(/([a-z])([A-Z])/g, '$1 $2')
      if (typeof v === 'number' && f instanceof z.ZodNumber)
        return (
          <Num
            key={k}
            name={name}
            value={v}
            on={(x) => on(f.isInt ? Math.round(x) : x)}
            min={f.minValue ?? -1e12}
            max={f.maxValue ?? 1e12}
            step={f.isInt ? 1 : 0.01}
          />
        )
      if (typeof v === 'boolean') return <Check key={k} name={name} value={v} on={on} />
      if (typeof v === 'string' && f instanceof z.ZodEnum)
        return <Choice key={k} name={name} value={v} options={f.options as string[]} on={on} />
    })
}
