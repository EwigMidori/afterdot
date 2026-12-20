// Keep the shipped level index as three columns. The app can decode these
// directly without creating tens of thousands of nested arrays and objects.
export function levelColumns(hints) {
  return {
    forms: hints.map(([form]) => form).join('\n')+'\n',
    roots: hints.map(([,,root]) => root).join('\n')+'\n',
    tiers: hints.map(([,tier]) => tier).join(''),
  }
}
