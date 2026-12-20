import { z } from 'zod'

// Structured clone keeps Date objects. SQLite and JSON archives use ISO timestamps.
export const timestamp = z.union([z.date(), z.iso.datetime({ offset: true }).pipe(z.coerce.date())])
