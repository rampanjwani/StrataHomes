import { textures } from './renderAssets'
import {landscapeLot} from './landscapeLot'
import { farBank } from './farBank'
import { shoreline, hazeColor } from './shoreline'
import { estate } from './estate'
import { atmosphere, swellVertex, swellFragment } from './weather'
import * as T from 'three'
import { smooth } from './parts'
import { plant } from './grove'

export const seaLevel = -1.72
const { sin, cos, abs, max } = Math
// A headland connects to the mainland on the south side of the plot.
export function elevation(x: number, z: number) {
  const inland = z + 22 + 2.8 * sin(0.19 * x) + 1.4 * cos(0.39 * x) - (0.012 * x * x) / (1 + abs(x) * 0.009)
  const side = 25 - abs(x) + 0.38 * z + 2 * sin(z * 0.21 + x * 0.09) + 1.3 * cos(0.43 * z)
  // Keep the cross street and both rows of front yards above the tide line.
  const cove = 2.1 * sin(x * .12) + 1.3 * cos(x * .23) + .55 * sin(x * .46)
  const block = Math.min(91 - abs(x - 7), z + 27 + cove, 67 - z)
  const coast = max(block, Math.min(inland, side)) + 0.19 * sin(x * 1.62 + z * 0.32) + 0.21 * cos(z * 1.2 + x * 0.61)
  const edge = max(abs(x) - 10.6, abs(z - 1) - 12.9)
  const dune =
    0.52 +
    0.31 * sin(0.49 * x + 0.14 * z) * cos(0.35 * z) +
    0.12 * sin(1.4 * x - 0.6 * z) +
    0.07 * cos(z * 2.3 + x * 1.81)
  const slope = seaLevel + coast * 0.103 + 0.53 * smooth(4, 10, coast) + dune * smooth(4, 8, coast)
  const bluff = sin(0.22 * x) * cos(0.16 * z) * 0.72 + sin(0.31 * z) * 0.28 + max(0, z - 24) * 0.026
  const lot = smooth(10.5, 13.5, z) * (1 - smooth(20, 25, abs(x))) * (1 - smooth(140, 158, z))
  // The level pad ends at the gardens. Leave the dunes and seabed at their
  // natural heights so water can intersect the terrain outside the block.
  const pad = smooth(5, 10, max(block, Math.min(91 - abs(x - 7), z + 25, 67 - z)))
  return (1 - pad) * (1 - lot) * smooth(0, 3, edge) * T.MathUtils.lerp(slope, bluff, smooth(9, 14, coast))
}
export function coast(parent: T.Group, compact: boolean, redraw: () => void) {
  const manager = new T.LoadingManager()
  const ready = new Promise<void>((resolve) => { manager.onLoad = resolve })
  const loader = textures(manager)
  const maps: T.Texture[] = []
  function map(name: string, repeat = 1) {
    const cached = maps.find((t) => t.name === name && t.repeat.x === repeat)
    if (cached) return cached
    const tex = loader.load('./coast/' + name + '.webp', redraw)
    tex.name = name
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.repeat.setScalar(repeat)
    tex.anisotropy = compact ? 2 : 4
    if (!name.endsWith('_n') && name !== 'weather') tex.colorSpace = T.SRGBColorSpace
    maps.push(tex)
    return tex
  }
  const sand = map('coast_sand_01'),
    sandNormal = map('coast_sand_01_n')
  const noise = map('weather'),
    sky = map('sky')
  const asphalt = map('modular_asphalt'), asphaltNormal = map('modular_asphalt_n')
  const turf = new T.MeshStandardMaterial({
    map: map('modular_lawn'),
    normalMap: map('modular_lawn_n'),
    roughness: 0.94,
  })
  const built = { value: 0 }
  turf.onBeforeCompile = (shader) => {
    shader.uniforms.roadColor = { value: asphalt }
    shader.uniforms.roadNormal = { value: asphaltNormal }
    shader.uniforms.night = night
    shader.uniforms.built = built
    shader.uniforms.aoLand = { value: village.ao }
    shader.uniforms.weather = { value: noise }
    shader.uniforms.beach = { value: sand }
    shader.uniforms.beachN = { value: sandNormal }
    shader.vertexShader =
      'varying vec3 ground;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nground=(modelMatrix*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 ground;uniform sampler2D beach,beachN,aoLand,weather,roadColor,roadNormal; uniform float built,night;\n' +
      shader.fragmentShader
        .replace(
          '#include <opaque_fragment>',
          `
          outgoingLight=mix(outgoingLight,${hazeColor},smoothstep(158.,325.,length(cameraPosition-ground)));
          #include <opaque_fragment>
        `,
        )
        .replace(
          '#include <fog_fragment>',
          `
          #ifdef USE_FOG
            float veil=smoothstep(fogNear,fogFar,vFogDepth)*(1.-smoothstep(161.,290.,vFogDepth));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,veil);
          #endif
        `,
        )
        .replace(
          '#include <map_fragment>',
          `
    vec2 site=ground.xz;
    // Warp both samples and their detail normals together. Do not align
    // the meadow texture with the regular grid used to triangulate the site.
    vec2 warp=vec2(texture2D(weather,site*.027).r,texture2D(weather,site.yx*.047+.31).r)-.5;
    vec2 field=site+warp*.64;
    float patches=texture2D(weather,field*.042).r;
    vec2 turn=mat2(.6,-.8,.8,.6)*site;
    vec2 turfA=mat2(.8,-.6,.6,.8)*field*.22;
    vec2 turfB=(turn-warp*.83)*.365;
    float blend=smoothstep(.21,.77,patches+.34*warp.y);
    vec3 lawn=mix(texture2D(map,turfA).rgb,texture2D(map,turfB).rgb,blend);
    float contact=texture2D(aoLand,vec2(.5,.8125)+site*vec2(3.,-3.)/512.).r;
    vec3 grit=texture2D(beach,site*.084).rgb;
    float scatter=texture2D(map,field*.037).g;
    float wash=1.-smoothstep(-1.14,-.35,ground.y+scatter*1.95+grit.r*.59-.32);
    wash=max(wash,smoothstep(16.,23.,-site.y+warp.x*2.+patches)*.86);
    float wet=1.-smoothstep(-1.69,-1.32,ground.y+grit.g*.38);
    vec3 meadow=lawn*mix(vec3(.29,.93,.48),vec3(.91,1.6,.63),smoothstep(.24,.79,patches))*(.88+1.57*scatter)*contact;
    vec2 outside=max(abs(site-vec2(0.,1.725))-vec2(9.84,7.57),0.);
    meadow*=1.-built*.48*exp(-2.9*length(outside));
    float flecks=texture2D(weather,turn*.16).r;
    float wild=smoothstep(10.,17.,max(abs(site.x),-site.y)+3.*(patches-.5));
    float straw=wild*smoothstep(.34,.76,flecks+.15*patches);
    meadow=mix(meadow,meadow*vec3(1.78,1.13,.76),straw);
    meadow*=.76+.48*flecks;
    meadow*=vec3(1.,.79,1.04);
    meadow*=.86+.24*smoothstep(.19,.76,patches+flecks*.15);
    // A low-contrast mowing pattern follows the long axis of each lawn.
    float lot=(1.-smoothstep(11.,12.,abs(site.x)))*(1.-smoothstep(14.9,15.4,site.y))*smoothstep(-11.8,-11.2,site.y);
    float passLine=sin(site.x*3.95+.29*site.y+.35*warp.x);
    float edge=min(abs(abs(site.x+4.38)-.88),abs(abs(site.x-6.18)-2.84));
    meadow*=1.+built*lot*(.056*passLine-.24*exp(-edge*7.)*smoothstep(9.15,9.7,site.y));
    meadow*=mix(vec3(1.),vec3(1.05,.95,1.12),built*lot);
    // The brick block joins two asphalt roads at its ends.
    float crossStreet=length(vec2(max(abs(site.x-7.)-65.,0.),site.y-20.9));
    float endRoad=length(vec2(abs(abs(site.x-7.)-65.),max(abs(site.y-21.)-28.,0.)));
    float curb=min(endRoad-.8,crossStreet)+.035*(flecks-.5)+.03*warp.x;
    float asphalt=1.-smoothstep(2.22,2.28,curb);
    float shoulder=1.-smoothstep(2.21,2.44,curb);
    vec2 roadUV=site*.23+warp*.026;
    vec3 pavement=texture2D(roadColor,roadUV).rgb*(.34+.23*flecks+.15*patches);
    // Running bond at the cross street, with a light gravel verge.
    vec2 courses=site*vec2(4.3,8.6);
    courses.x+=.5*mod(floor(courses.y),2.);
    vec2 joint=abs(fract(courses)-.5);
    float mortar=smoothstep(.418,.49,max(joint.x,joint.y));
    float tone=fract(sin(dot(floor(courses),vec2(12.9898,78.233)))*43758.54);
    float detail=1.-smoothstep(.32,1.5,length(fwidth(courses)));
    vec3 brick=mix(vec3(.29,.137,.079),vec3(.43,.222,.146),mix(.46,tone,detail));
    brick*=.8+.32*flecks-.26*mortar*detail;
    float lane=(1.-smoothstep(2.22,2.28,crossStreet))*smoothstep(2.93,3.04,endRoad);
    pavement=mix(pavement,brick,lane*.9);
    float verge=(1.-smoothstep(4.02,4.08,crossStreet))*smoothstep(2.2,2.29,crossStreet);
    meadow=mix(meadow,grit*vec3(1.35,1.27,1.18),verge);
    meadow=mix(meadow,grit*vec3(.42,.41,.38),shoulder);
    meadow=mix(meadow,pavement,asphalt);
    meadow*=mix(1.,contact,max(verge,asphalt));
    vec3 shore=grit*vec3(1.63,1.56,1.46)*(1.-.71*wet);
    // Street lamps stand on the verge on both sides of the lot.
    vec2 lampDelta=vec2(min(abs(abs(site.x)-14.7),abs(abs(site.x)-30.)),site.y-15.4);
    float spill=night*exp(-dot(lampDelta,lampDelta)*.19);
    meadow+=vec3(.22,.129,.065)*spill;
    diffuseColor.rgb*=mix(meadow,shore,wash);
  `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    vec3 n=mix(texture2D(normalMap,turfA).xyz,texture2D(normalMap,turfB).xyz,blend);
    n=mix(n,texture2D(beachN,site*.084).xyz,wash);
    n=mix(n,texture2D(roadNormal,roadUV).xyz,asphalt)*2.-1.;
    n.xy*=mix(.84,.18,asphalt);
    normal=normalize(tbn*n);
  `,
        )
  }
  // Non-uniform samples put the triangles near the tide line, leaving the horizon cheap.
  function axis(extra: number[]) {
    const a = [-650, -310, -230, -170, -125, -95, -76, -64, -55, -49, -45]
    const step = compact ? 0.8 : 0.52
    for (let i = -42; i < 42; i += step) a.push(i)
    return [
      ...new Set([...a, ...extra, 43, 46, 50, 56, 64, 76, 95, 125, 140, 146, 155, 170, 230, 310, 650]),
    ].sort((a, b) => a - b)
  }
  const xs = axis([-62,-58,-54,-9.85, 9.85,68,72,76,80,84,88,92]),
    zs = axis([-14,-12,-5.85, 9.3,49,53,59,62,65,68])
  const terrain: number[] = [],
    water: number[] = [],
    indices: number[] = [],
    waves: number[] = [],
    uv: number[] = [],
    depth: number[] = []
  for (const [j, z] of zs.entries())
    for (const [i, x] of xs.entries()) {
      const h = elevation(x, z)
      terrain.push(x, h, z)
      water.push(x, seaLevel, z)
      depth.push(seaLevel - h)
      uv.push(x * 0.21, z * 0.21)
      if (i === 0 || j === 0) continue
      const d = j * xs.length + i,
        c = d - 1,
        b = d - xs.length,
        a = b - 1
      if (!(x > -9.85 && x <= 9.85 && z > -5.85 && z <= 9.3)) indices.push(a, c, b, b, c, d)
      if ([a, b, c, d].some((k) => depth[k] > 0)) waves.push(a, c, b, b, c, d)
    }
  const land = new T.BufferGeometry()
  land.setAttribute('position', new T.Float32BufferAttribute(terrain, 3))
  land.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  land.setIndex(indices)
  land.computeVertexNormals()
  const terrainMesh = new T.Mesh(land, turf)
  terrainMesh.receiveShadow = true
  parent.add(terrainMesh)
  const surface = new T.BufferGeometry()
  surface.setAttribute('position', new T.Float32BufferAttribute(water, 3))
  surface.setAttribute('depthBelow', new T.Float32BufferAttribute(depth, 1))
  surface.setIndex(waves)
  const night = { value: 0 }
  const sunRay = { value: new T.Vector3() }
  const profile = shoreline(parent, night, map('ridgeline'))
  const bank = farBank(parent, map('bank_trees'), seaLevel, compact)
  const uniforms = {
    villageStrip: { value: bank.reflection },
    skyMap: { value: sky },
    profile: { value: profile },
    sunRay,
    weather: { value: noise },
    tide: { value: 0 },
    night,
    ripples: { value: sandNormal },
  }
  const ocean = new T.Mesh(
    surface,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: swellVertex,
      fragmentShader: swellFragment,
    }),
  )
  parent.add(ocean, atmosphere(noise, night, sunRay, sky, uniforms.tide))
  const village = estate(parent, sky, profile, night, map, uniforms.tide, seaLevel)
  const updateGarden=landscapeLot(parent,compact,uniforms.tide,map('pine_bark'),village.footprint)
  const groveInfo = plant(parent, compact, elevation, map, uniforms.tide, village.footprint)
  const soil = new T.MeshStandardMaterial({
    map: map('dirt', 3),
    normalMap: map('dirt_n', 3),
    roughness: 0.97,
  })
  return {
    ready,
    sky,
    profile,
    tide: uniforms.tide,
    glassNormal: map('modular_glass_n'),
    turf,
    grassGeo: groveInfo.grassGeo,
    bladeMat: groveInfo.grassMat,
    sunRay,
    noise,
    soil,
    update(dusk: number, p: number) {
      built.value = smooth(0.315, 0.457, p)
      updateGarden(p)
      groveInfo.clearPaths(p)
      uniforms.night.value = dusk
      bank.update(dusk)
      village.update(p)
      groveInfo.setNeighborhoodVisible(p < 0.74 || p > 0.91)
    },
    animate(seconds: number) {
      uniforms.tide.value = seconds
    },
    dispose() {
      bank.reflection.dispose()
      village.ao.dispose()
      maps.forEach((t) => t.dispose())
    },
  }
}
