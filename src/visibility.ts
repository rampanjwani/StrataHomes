import * as T from 'three'

// The house is rigid except for door/gate pivots. A long strip of trim can
// pass the sphere test from several rooms away. Test its actual world box
// as well, including the horizontal cut used while assembling the house.
export function boundHouse(root: T.Group) {
  root.traverse((node) => {
    if (
      !(node instanceof T.Mesh) ||
      node instanceof T.InstancedMesh ||
      node instanceof T.SkinnedMesh ||
      node.morphTargetInfluences
    )
      return
    node.updateMatrix()
    node.matrixAutoUpdate = false
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
    const bounds = new T.Box3()
    const world = new T.Matrix4()
    const original = node.intersectsFrustum
    node.intersectsFrustum = function (frustum) {
      if (!original.call(this, frustum)) return false
      if (bounds.isEmpty() || !world.equals(this.matrixWorld)) {
        world.copy(this.matrixWorld)
        bounds.copy(this.geometry.boundingBox!).applyMatrix4(world).expandByScalar(0.005)
      }
      const material = this.material
      const plane = !Array.isArray(material) && material.clipShadows && material.clippingPlanes?.[0]
      if (plane && plane.normal.y === -1 && bounds.min.y > plane.constant) return false
      return frustum.intersectsBox(bounds)
    }
  })
}

// Layer zero is shared. A separate instance stream for each pass allows a
// tree behind the viewer to cast a shadow without drawing it in the main view.
export function partitionLandscape(plot: T.Group, camera: T.Camera, lights: T.LightShadow[]) {
  const sources: T.InstancedMesh[] = []
  plot.traverse((o) => {
    if (!(o instanceof T.InstancedMesh) || !o.frustumCulled || o.count < 2) return
    if (!(o.material instanceof T.MeshStandardMaterial) || o.material.transparent) return
    // Billboard crowns turn towards each camera in the vertex shader.
    if (o.material.map?.name === 'bank_trees' || o.geometry.getAttribute('instanceOffset')) return
    const triangles = (o.geometry.index ?? o.geometry.attributes.position).count / 3
    if (triangles * o.count >= 8000) sources.push(o)
  })
  camera.layers.enable(1)
  lights.forEach((shadow, i) => shadow.camera.layers.enable(i + 2))
  for (const source of sources) {
    const geo = source.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const box = geo.boundingBox!
    // Bound the maximum sway from weather.ts, including grass droop.
    const h = Math.max(0, box.max.y)
    const grass = !source.castShadow && !source.userData.canopy
    const margin = grass ? h * 0.8 + 0.1 : 0.1 + 0.01 * h * h
    const world = new T.Matrix4()
    const instance = new T.Matrix4()
    const root = new T.Vector3()
    const boxes: T.Box3[] = []
    const tileSizes: number[] | undefined = source.userData.grassTiles
    const tileBox = new T.Box3()
    let version = -1
    let count = -1
    let revision = 0
    function refreshBounds() {
      if (
        version === source.instanceMatrix.version &&
        count === source.count &&
        world.equals(source.matrixWorld)
      )
        return
      version = source.instanceMatrix.version
      revision++
      count = source.count
      world.copy(source.matrixWorld)
      if (tileSizes) {
        let first = 0
        for (let i = 0; i < tileSizes.length; i++) {
          const bounds = (boxes[i] ??= new T.Box3()).makeEmpty()
          const end = first + tileSizes[i]
          for (; first < end; first++) {
            source.getMatrixAt(first, instance)
            bounds.union(tileBox.copy(box).applyMatrix4(instance))
          }
          bounds.expandByScalar(margin).applyMatrix4(world)
        }
        return
      }
      for (let i = 0; i < count; i++) {
        source.getMatrixAt(i, instance)
        const bounds = (boxes[i] ??= new T.Box3())
        bounds.copy(box).applyMatrix4(instance).expandByScalar(margin).applyMatrix4(world)
      }
    }
    // Keep the source as the authoritative transform and growth animation.
    source.layers.disableAll()
    for (let pass = 0; pass <= (source.castShadow ? lights.length : 0); pass++) {
      const view = new T.InstancedMesh(geo, source.material, source.instanceMatrix.count)
      view.layers.set(pass + 1)
      view.receiveShadow = source.receiveShadow
      view.castShadow = pass !== 0
      view.customDepthMaterial = source.customDepthMaterial
      view.matrixAutoUpdate = false
      if (source.instanceColor)
        view.instanceColor = new T.InstancedBufferAttribute(
          new Float32Array(source.instanceColor.array.length),
          3,
        )
      const indices = new Int32Array(tileSizes?.length ?? source.instanceMatrix.count).fill(-1)
      if (tileSizes) view.instanceMatrix.setUsage(T.DynamicDrawUsage)
      let uploaded = -1
      const last = new T.Frustum()
      const lawn = tileSizes || source.userData.lawn
      const canopy = !pass && source.userData.canopy
      let travelling = false
      let lastRevision = -1
      view.intersectsFrustum = (frustum) => {
        if (canopy === 'far' && !camera.userData.travelling) return false
        if (!source.intersectsFrustum(frustum)) return false
        view.boundingSphere = source.boundingSphere
        refreshBounds()
        const thin = Boolean((lawn || canopy) && !pass && camera.userData.travelling)
        if (thin !== travelling) {
          travelling = thin
          lastRevision = uploaded = -1
        }
        // Wind can animate for hundreds of frames with a stationary view.
        // Only reuse visibility if the plants AND all six planes are unchanged.
        if (frustum instanceof T.Frustum) {
          if (revision === lastRevision && last.planes.every((p, i) => p.equals(frustum.planes[i])))
            return view.count > 0
          last.copy(frustum)
          lastRevision = revision
        } else lastRevision = -1
        let visible = 0
        let changed = false
        if (tileSizes) {
          // The GPU discards the few blades outside each boundary tile.
          // Unchanged tiles need no matrix copies or uploads.
          let start = 0
          for (let i = 0; i < tileSizes.length; i++) {
            const end = Math.min(count, start + tileSizes[i])
            if (start >= count) break
            // Distant grass clumps are smaller than a few pixels. Keep the
            // original textured ground and all close blades during motion.
            const offset =
              frustum.intersectsBox(boxes[i]) && (!thin || boxes[i].distanceToPoint(camera.position) < 22)
                ? visible
                : -1
            if (offset >= 0) {
              if (uploaded !== version || indices[i] !== offset) {
                view.instanceMatrix.array.set(
                  source.instanceMatrix.array.subarray(start * 16, end * 16),
                  offset * 16,
                )
                changed = true
              }
              visible += end - start
            }
            indices[i] = offset
            start = end
          }
          if (changed) view.instanceMatrix.addUpdateRange(0, visible * 16)
        } else
          for (let i = 0; i < count; i++) {
            if (!frustum.intersectsBox(boxes[i])) continue
            if (thin) {
              // Both canopy meshes must switch at the same distance. Their
              // bounding boxes differ slightly, but the roots are identical.
              source.getMatrixAt(i, instance)
              root.setFromMatrixPosition(instance).applyMatrix4(world)
              const distant = root.distanceToSquared(camera.position) >= 22 * 22
              if (distant !== (canopy === 'far')) continue
            }
            if (uploaded !== version || indices[visible] !== i) {
              indices[visible] = i
              view.instanceMatrix.copyAt(visible, source.instanceMatrix, i)
              if (source.instanceColor) view.instanceColor!.copyAt(visible, source.instanceColor, i)
              changed = true
            }
            visible++
          }
        if (uploaded !== version) indices.fill(-1, visible)
        uploaded = version
        view.count = visible
        if (changed) {
          view.instanceMatrix.needsUpdate = true
          if (view.instanceColor) view.instanceColor.needsUpdate = true
        }
        return visible > 0
      }
      source.add(view)
    }
  }
}
