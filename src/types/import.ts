import { z } from 'zod'
import { manifestSchema } from './manifest'
import { msgSchema } from './message'

export const importResultSchema = z.object({
  manifest: manifestSchema,
  notes: z.array(msgSchema)
})
export type ImportResult = z.infer<typeof importResultSchema>

export interface IncludeRule {
  folder: string
  path: string
}
