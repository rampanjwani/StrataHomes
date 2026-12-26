// Preserve canopy coverage after dropping small disconnected leaves. Expand
// each surviving leaf about its own center, without moving the branches.
export function fillCanopy(primitive, scale) {
  const pos = primitive.getAttribute('POSITION').getArray()
  const indices = primitive.getIndices().getArray()
  const roots = Int32Array.from({ length: pos.length / 3 }, (_, i) => i)
  function root(i) {
    while (i !== roots[i]) i = roots[i] = roots[roots[i]]
    return i
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = root(indices[i])
    roots[root(indices[i + 1])] = a
    roots[root(indices[i + 2])] = a
  }
  const sums = new Float64Array(roots.length * 4)
  for (let i = 0; i < roots.length; i++) {
    const j = root(i) * 4
    for (let k = 0; k < 3; k++) sums[j + k] += pos[i * 3 + k]
    sums[j + 3]++
  }
  for (let i = 0; i < roots.length; i++) {
    const j = root(i) * 4
    if (sums[j + 3] > 20) continue
    for (let k = 0; k < 3; k++) {
      const center = sums[j + k] / sums[j + 3]
      pos[i * 3 + k] = center + (pos[i * 3 + k] - center) * scale
    }
  }
}
