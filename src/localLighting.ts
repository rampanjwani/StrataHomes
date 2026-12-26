import * as T from 'three'

// Three normally expands the full specular/diffuse calculation for every
// point light. Our room lights have short ranges and no shadow samplers.
// Use a single loop and skip the BRDF if the light contributes zero.
// Directional and spot shadow code stays on Three's normal path.
const prepared = new WeakSet<T.Material>()
export function localLighting(scene: T.Object3D) {
  const chunk = T.ShaderChunk.lights_fragment_begin
  const start = chunk.indexOf('#pragma unroll_loop_start')
  const end = chunk.indexOf('#pragma unroll_loop_end')
  const body = chunk.slice(start, end)
  const direct = body.match(/RE_Direct\( directLight, [^;]+;/)?.[0]
  if (start < 0 || end <= start || !body.includes('pointLights[ i ]') || !direct) return
  const replacement =
    chunk.slice(0, start) +
    `
    #if NUM_POINT_LIGHT_SHADOWS > 0
    ${body}#pragma unroll_loop_end
    #else
      for (int lamp = 0; lamp < NUM_POINT_LIGHTS; lamp++) {
        pointLight = pointLights[lamp];
        if (pointLight.color == vec3(0.0)) continue;
        // Most exterior fragments are outside every room lamp's finite radius.
        vec3 delta = pointLight.position - geometryPosition;
        if (pointLight.distance > 0.0 && dot(delta,delta) >= pointLight.distance * pointLight.distance) continue;
        getPointLightInfo(pointLight, geometryPosition, directLight);
        if (directLight.visible) {
          ${direct}
        }
      }
    #endif
  ` +
    chunk.slice(end + '#pragma unroll_loop_end'.length)
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const mat = mesh.material
    if (!(mat instanceof T.MeshStandardMaterial) || prepared.has(mat)) return
    prepared.add(mat)
    const compile = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-local-light-loop'
    mat.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      // The excavation material chains the terrain compile hook.
      if (!shader.fragmentShader.includes('#include <lights_fragment_begin>')) return
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', replacement)
    }
    mat.needsUpdate = true
  })
}
