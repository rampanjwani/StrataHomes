import { textures } from './renderAssets'
import * as T from 'three'
import { smooth } from './parts'

// Each atlas tile is one horizontal slice of the house. Interpolate the
// neighboring slices so shadows follow the geometry across levels.
export function finishes(
  redraw: () => void,
  sky: T.Texture,
  profile: T.Texture,
  compact: boolean,
  glassNormal: T.Texture,
  roomLighting?: T.Texture,
) {
  const manager = new T.LoadingManager()
  const ready = new Promise<void>((resolve) => { manager.onLoad = resolve })
  const loader = textures(manager)
  function detail(id: string) {
    const t = loader.load('./interior/' + id + '.webp', redraw)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = compact ? 2 : 4
    return t
  }
  const wallTile = detail('white_plaster_02'),
    oakTile = detail('oak_veneer_01')
  const parquet = detail('herringbone_parquet')
  parquet.colorSpace = T.SRGBColorSpace
  // A probe of the finished rooms supplies interior reflections instead of the outdoor sky.
  const probe = new URLSearchParams(location.search).has('bakeRoom') ? null : detail('room-reflection')
  if (probe) {
    probe.colorSpace = T.SRGBColorSpace
    probe.mapping = T.EquirectangularReflectionMapping
    probe.wrapT = T.ClampToEdgeWrapping
  }
  const street = loader.load('./coast/street-reflection.webp', redraw)
  street.colorSpace = T.SRGBColorSpace
  street.wrapS = T.RepeatWrapping
  const field = loader.load('./models/house-contact.webp', redraw)
  field.flipY = false
  field.generateMipmaps = false
  field.minFilter = T.LinearFilter
  const built = { value: 0 },
    evening = { value: 0 },
    inside = { value: 0 }
  const grain = new Uint8Array(256 * 256)
  let seed = 837
  for (let i = 0; i < grain.length; i++) grain[i] = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  const plaster = new T.DataTexture(grain, 256, 256, T.RedFormat)
  plaster.wrapS = plaster.wrapT = T.RepeatWrapping
  plaster.generateMipmaps = true
  plaster.minFilter = T.LinearMipMapLinearFilter
  plaster.magFilter = T.LinearFilter
  plaster.needsUpdate = true

  function apply(m: T.MeshStandardMaterial, exterior: boolean) {
    if (m.name === 'Cotton percale') {
      // Restore the fine weave lost in the mipmaps at grazing angles.
      m.customProgramCacheKey = () => 'cotton-weave'
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 yarn=vMapUv*vec2(54.,68.);
          float visibleThread=1.-smoothstep(.2,.64,max(fwidth(yarn.x),fwidth(yarn.y)));
          float thread=sin(6.283*yarn.x)*sin(6.283*yarn.y+sin(3.142*yarn.x));
          float tuft=texture2D(map,vMapUv*.32).r;
          diffuseColor.rgb*=1.+visibleThread*.098*thread+clamp((tuft-.283)*1.25,-.11,.12);
        `,
        )
      }
      return
    }
    const glass = /Window_Glass/.test(m.name)
    const wall = /PaintedPlaster/.test(m.name)
    const roof = /RoofingTiles/.test(m.name)
    const siding = exterior && /Wood058/.test(m.name)
    const wood = /Wood042/.test(m.name)
    const paving = m.name === 'Broom concrete'
    const garage = m.name === 'Garage oak'
    const furnishing =
      /sofa_03|chair|table_01|Nightstand|Furniture wood|Flatweave|Washed linen|Old wood|Black wood/.test(m.name)
    if (probe && (wood || furnishing || /Marble|Kitchen_|Mirror|Aluminum|Doorknob|Bright metal/.test(m.name))) {
      m.envMap = roomLighting ?? probe
      m.envMapIntensity = wood ? 1.36 : 2.05
    }
    if (
      !garage &&
      !paving &&
      !furnishing &&
      !glass &&
      !wall &&
      !roof &&
      !siding &&
      !wood &&
      !/Kitchen_|Brick|Marble|Fabric060|Wood058|Window_Frame/.test(m.name)
    )
      return
    if (roof || siding || wood) {
      if (m.roughnessMap && m.normalMap) m.roughnessMap.repeat.copy(m.normalMap.repeat)
      m.normalScale.setScalar(roof ? 0.72 : siding ? 0.58 : 0.56)
    }
    if (roof) {
      m.color.setRGB(1.98, 2.17, 2.33)
      for (const map of [m.map, m.roughnessMap, m.normalMap])
        if (map) {
          map.repeat.setScalar(20.5)
          map.anisotropy = m.map?.anisotropy ?? 2
        }
    }
    if (wood) {
      m.roughness = 0.47
      m.normalScale.setScalar(0.18)
    }
    if (glass) {
      // Thin windows need a clear view in both directions, even when the
      // camera passes through the doorway. Avoid a full transmission pass.
      if (m instanceof T.MeshPhysicalMaterial) m.transmission = 0
      m.normalMap = glassNormal
      m.normalScale.setScalar(0.115)
      m.color.setRGB(0.5, 0.793, 1).multiplyScalar(0.36)
      m.metalness = 0.16
      m.roughness = 0.075
      m.envMapIntensity = 2.1
      m.forceSinglePass = true
    }
    m.customProgramCacheKey = () => ['finish', glass, wall, roof, siding, wood, paving, garage].join('-')
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        houseShade: { value: field },
        streetMap: { value: street },
        roomMap: { value: probe },
        skyPlate: { value: sky },
        treeLine: { value: profile },
        surfaceTile: { value: wood ? parquet : wall || paving ? wallTile : oakTile },
        grain: { value: plaster },
        built,
        evening,
        inside,
      })
      shader.vertexShader =
        'varying vec3 sitePoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        sitePoint=(modelMatrix*vec4(transformed,1.)).xyz;
        #include <project_vertex>`,
        )
      shader.fragmentShader =
        `
        varying vec3 sitePoint;
        uniform sampler2D houseShade,grain,surfaceTile,skyPlate,treeLine,roomMap,streetMap;
        uniform float built,evening,inside;
        float layerShade(vec2 p,float i){
          vec2 tile=vec2(mod(i,9.),floor(i/9.));
          return texture2D(houseShade,(tile+p)/vec2(9.,8.)).r;
        }
        float contact(vec3 p){
          vec2 uv=clamp((p.xz*8.+vec2(84.,54.))/vec2(168.,136.),.005,.995);
          float y=clamp(p.y*8.+.5,0.,70.99);
          return mix(layerShade(uv,floor(y)),layerShade(uv,floor(y)+1.),fract(y));
        }
      ` + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        ${
          paving
            ? `
          // Aggregate, edge staining and tire wear within the concrete panels.
          vec2 p=sitePoint.xz;
          float tracks=exp(-15.*pow(abs(abs(mod(p.x-3.34,2.84)-1.42)-.85),2.));
          float aggregate=texture2D(surfaceTile,p*.43).r;
          float weather=texture2D(grain,p*.013).r;
          float mottling=texture2D(surfaceTile,p*.096+.17).g;
          float edge=abs(p.x-6.18);
          float stain=smoothstep(2.18,2.84,edge)*.14+.29*(1.-smoothstep(9.,9.8,p.y));
          diffuseColor.rgb*=(.43+.71*aggregate+.16*weather+.37*mottling)
            *(1.-(.16*tracks+stain)*step(3.,p.x));
          diffuseColor.rgb*=.95+.09*texture2D(grain,vec2(p.x*.07,p.y*1.22)).r;
        `
            : ''
        }
        ${
          wood
            ? `vec2 boards=mat2(.8,-.6,.6,.8)*sitePoint.xz*.255;
          vec3 oak=texture2D(surfaceTile,boards).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,oak*vec3(.94,.88,.83),.9);`
            : ''
        }
        ${
          siding
            ? `
          float grainLine=texture2D(surfaceTile,vec2((sitePoint.x+sitePoint.z)*.81,sitePoint.y*.34)).g;
          float board=(sitePoint.x+sitePoint.z)/.196;
          float sunFade=texture2D(grain,vec2(board*.004,sitePoint.y*.006)).r;
          float worn=texture2D(surfaceTile,vec2(board*.22,sitePoint.y*.46)).r;
          diffuseColor.rgb*=.78+.2*sunFade+.19*worn;
          float gap=abs(fract(board+.5)-.5);
          float seam=1.-smoothstep(.005,.023+fwidth(board),gap);
          float grazing=1.-smoothstep(.07,.39,fwidth(board));
          diffuseColor.rgb*=(.84+.39*grainLine+.038*sin(floor(board)*31.18))*(1.-.48*seam*grazing);
          diffuseColor.rgb*=.91+.09*smoothstep(0.,.24,abs(sitePoint.y-3.29));
          diffuseColor.rgb*=.78+.22*smoothstep(.62,1.07,sitePoint.y);
        `
            : ''
        }
        ${
          wall
            ? `
          vec2 surfaceUV=vec2(sitePoint.x+sitePoint.z,sitePoint.y+sitePoint.z);
          float stipple=texture2D(grain,surfaceUV*1.28).r;
          float plasterGrain=texture2D(surfaceTile,surfaceUV*.64).g;
          diffuseColor.rgb*=.81+.38*plasterGrain;
          diffuseColor.rgb*=.932+.078*stipple+.058*texture2D(grain,surfaceUV*.045).r;
        `
            : ''
        }
        ${
          roof
            ? `
          // Vary the weathering across the roof without repeating the same stain on every tile.
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.25,.6,.15)))*vec3(.75,.91,1.16),.42);
          vec2 course=vMapUv*vec2(8.,16.);
          float row=floor(course.y);
          float tab=floor(course.x+.5*mod(row,2.));
          float tabColor=texture2D(grain,vec2(tab,row)/256.).r;
          float lip=1.-smoothstep(.008,.049+fwidth(course.y),fract(course.y));
          float variation=texture2D(grain,sitePoint.xz*.0036).r;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.063,.071,.079),.24);
          diffuseColor.rgb*= (.78+.33*variation+.13*tabColor)*(1.-.39*lip*(1.-smoothstep(.11,.5,fwidth(course.y))));
          diffuseColor.rgb*=.79+.21*smoothstep(3.52,4.14,sitePoint.y);
        `
            : ''
        }
      `,
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        ${
          glass
            ? `
          vec3 eye=normalize(vViewPosition);
          float edge=pow(1.-clamp(abs(dot(normal,eye)),0.,1.),4.);
          vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float angle=atan(ray.z,ray.x)*.15915494;
          vec2 skyUV=vec2(.21+angle,.5+asin(clamp(ray.y,0.,1.))*.31830989);
          vec3 clouds=texture2D(skyPlate,skyUV).rgb;
          vec4 bank=texture2D(treeLine,vec2(atan(ray.x,ray.z)*.159155,clamp(ray.y*4.8+.09,0.,1.)));
          vec3 reflection=mix(clouds*1.48,bank.rgb*.45,bank.a);
          reflection=mix(vec3(.053,.069,.042),reflection,smoothstep(-.2,.01,ray.y));
          reflection*=mix(vec3(1.),vec3(.21,.31,.52),evening);
          vec2 roomUV=vec2(.5+angle,.5+asin(clamp(ray.y,-1.,1.))*.31830989);
          reflection=mix(reflection,texture2D(roomMap,roomUV).rgb*2.1,inside);
          // Project the reflected ray onto the opposite front yards before sampling
          // the street panorama. Window positions therefore change the sight line.
          float distanceToStreet=clamp((30.-sitePoint.z)/max(.1,ray.z),0.,46.);
          vec3 sight=normalize(sitePoint+ray*distanceToStreet-vec3(0.,2.45,9.86));
          vec2 streetUV=vec2(.5+atan(sight.z,sight.x)*.159155,.5+asin(clamp(sight.y,-1.,1.))*.31831);
          vec3 street=texture2D(streetMap,streetUV).rgb*2.22;
          street*=mix(vec3(1.),vec3(.19,.27,.48),evening);
          float front=smoothstep(.32,.72,ray.z)*(1.-inside)*smoothstep(4.,4.45,sitePoint.z);
          reflection=mix(reflection,street,front);
          float fresnel=.34+.61*edge;
          diffuseColor.a=mix(.32,.86,edge)+.035*evening-.105*inside;
          reflectedLight.indirectSpecular+=reflection*fresnel*(1.-.55*inside)/diffuseColor.a;
          totalEmissiveRadiance*=.56+.44*smoothstep(.93,2.9,sitePoint.y);
        `
            : `
          vec3 facing=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
          float shade=contact(sitePoint+.18*facing);
          float cavity=smoothstep(.12,.82,shade)*built;
          float edgeOcclusion=contact(sitePoint+.065*facing);
          cavity=max(cavity,.54*built*smoothstep(.19,.8,edgeOcclusion));
          reflectedLight.indirectDiffuse*=1.-.8*cavity;
          reflectedLight.indirectSpecular*=1.-.6*cavity;
          totalEmissiveRadiance*=1.-.75*cavity;
          reflectedLight.directDiffuse*=1.-.26*cavity;
          // Confine warm lantern spill to the garage facade.
          vec3 lampDelta=sitePoint-vec3(sitePoint.x<6.18?3.13:9.06,2.58,9.13);
          float radial=dot(lampDelta,lampDelta);
          float falloff=exp(-1.35*radial)/(1.+2.6*radial);
          float beam=1.-smoothstep(.16,.52+.49*abs(lampDelta.y),abs(lampDelta.x));
          totalEmissiveRadiance+=evening*vec3(1.,.54,.21)*diffuseColor.rgb*falloff*(1.+1.8*beam)*smoothstep(8.84,8.94,sitePoint.z);
          ${
            garage
              ? `
          vec2 insetUV=vec2((abs(sitePoint.x-6.18)-.128)/.794,(sitePoint.y-.733)/.831);
          vec2 margin=abs(fract(insetUV)-.5);
          float recess=(1.-smoothstep(9.018,9.044,sitePoint.z))*(1.-smoothstep(2.39,2.44,sitePoint.y));
          float occlusion=smoothstep(.23,.44,max(margin.x,margin.y));
          reflectedLight.directDiffuse*=1.-recess*occlusion*.41;
          reflectedLight.indirectDiffuse*=1.-recess*occlusion*.54;
          `
              : ''
          }
          ${
            wood
              ? `
          // Warm light falling under the dining and reading lamps.
          vec2 delta=sitePoint.xz-(sitePoint.x<0.?vec2(-2.54,-.38):vec2(2.45,3.22));
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(.53,.26,.085)*evening*exp(-dot(delta,delta)*1.3);
          `
              : ''
          }
          ${
            wall || siding
              ? `
            vec2 lampOffset=sitePoint.xy-vec2(sitePoint.x< -4.38?-5.09:-3.52,2.58);
            float cone=abs(lampOffset.x)/(.09+.46*abs(lampOffset.y));
            float pool=exp(-cone*cone-2.4*abs(lampOffset.y)-8.*abs(sitePoint.z-6.01));
            totalEmissiveRadiance+=vec3(1.,.52,.19)*pool*evening*1.3;
          `
              : ''
          }
        `
        }
      `,
        )
    }
  }
  return {
    ready,
    apply,
    update(p: number, indoors: number) {
      built.value = smooth(0.554, 0.614, p)
      evening.value = smooth(0.613, 0.653, p)
      inside.value = indoors
    },
    dispose() {
      wallTile.dispose()
      oakTile.dispose()
      parquet.dispose()
      street.dispose()
      probe?.dispose()
      field.dispose()
      plaster.dispose()
    },
  }
}
