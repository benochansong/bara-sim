import type { Study } from './model'
const studies = import.meta.glob<Study>('./cases/*.ts', { eager: true, import: 'default' })
export const catalog = Object.values(studies).sort((a, b) => a.id - b.id)
