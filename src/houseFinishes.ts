import * as T from 'three'
import { smooth } from './parts'

// Each atlas tile is one horizontal slice of the house. Interpolate the
// neighboring slices so shadows follow the geometry across levels.
export function finishes(redraw: () => void,sky:T.Texture,profile:T.Texture,compact:boolean) {
  const loader=new T.TextureLoader()
  function detail(id:string){
    const t=loader.load('./interior/'+id+'.webp',redraw)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=compact?2:4
    return t
  }
  const wallTile=detail('white_plaster_02'),oakTile=detail('oak_veneer_01')
  const parquet=detail('herringbone_parquet')
  parquet.colorSpace=T.SRGBColorSpace
  const field = new T.TextureLoader().load('./models/house-contact.webp', redraw)
  field.flipY = false
  field.generateMipmaps = false
  field.minFilter = T.LinearFilter
  const built = { value: 0 },
    evening = { value: 0 },
    inside = { value: 0 }
  const grain = new Uint8Array(256 * 256)
  let seed = 837
  for (let i = 0; i < grain.length; i++)
    grain[i] = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  const plaster = new T.DataTexture(grain, 256, 256, T.RedFormat)
  plaster.wrapS = plaster.wrapT = T.RepeatWrapping
  plaster.generateMipmaps = true
  plaster.minFilter = T.LinearMipMapLinearFilter
  plaster.magFilter = T.LinearFilter
  plaster.needsUpdate = true

  function apply(m: T.MeshStandardMaterial, exterior: boolean) {
    const glass = /Window_Glass/.test(m.name)
    const wall = /PaintedPlaster/.test(m.name)
    const roof = /RoofingTiles/.test(m.name)
    const siding = exterior && /Wood058/.test(m.name)
    const wood = /Wood042/.test(m.name)
    if (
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
      m.normalScale.setScalar(roof ? 1.23 : siding ? 0.94 : 0.56)
    }
    if (roof) {
      m.color.setRGB(0.91, 1.11, 1.38)
      for (const map of [m.map, m.roughnessMap, m.normalMap])
        if (map) {
          map.repeat.setScalar(12.5)
          map.anisotropy = m.map?.anisotropy ?? 2
        }
    }
    if (wood) {
      m.roughness=.56
      m.normalScale.setScalar(.18)
    }
    if (glass) {
      // Thin windows need a clear view in both directions, even when the
      // camera passes through the doorway. Avoid a full transmission pass.
      if (m instanceof T.MeshPhysicalMaterial) m.transmission = 0
      m.color.set('#637985')
      m.metalness = 0.16
      m.roughness = 0.075
      m.envMapIntensity = 2.1
      m.forceSinglePass = true
    }
    m.customProgramCacheKey = () => ['finish', glass, wall, roof, siding, wood].join('-')
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        houseShade: { value: field },
        skyPlate:{value:sky},treeLine:{value:profile},
        surfaceTile:{value:wood?parquet:wall?wallTile:oakTile},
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
        uniform sampler2D houseShade,grain,surfaceTile,skyPlate,treeLine;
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
        ${wood?`vec2 boards=mat2(.8,-.6,.6,.8)*sitePoint.xz*.255;
          vec3 oak=texture2D(surfaceTile,boards).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,oak*vec3(.73,.69,.64),.81);`:""}
        ${
          siding
            ? `
          float grainLine=texture2D(surfaceTile,vec2((sitePoint.x+sitePoint.z)*.81,sitePoint.y*.34)).g;
          float board=(sitePoint.x+sitePoint.z)/.196;
          float gap=abs(fract(board+.5)-.5);
          float seam=1.-smoothstep(.005,.023+fwidth(board),gap);
          float grazing=1.-smoothstep(.07,.39,fwidth(board));
          diffuseColor.rgb*=(.83+.35*grainLine+.022*sin(floor(board)*31.18))*(1.-.33*seam*grazing);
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
          diffuseColor.rgb*=.85+.29*texture2D(grain,sitePoint.xz*.004).r;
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
          float fresnel=.26+.68*edge;
          diffuseColor.a=mix(.32,.86,edge)+.035*evening-.105*inside;
          reflectedLight.indirectSpecular+=reflection*fresnel*(1.-.55*inside)/diffuseColor.a;
          totalEmissiveRadiance*=.56+.44*smoothstep(.93,2.9,sitePoint.y);
        `
            : `
          vec3 facing=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
          float shade=contact(sitePoint+.18*facing);
          float cavity=smoothstep(.12,.82,shade)*built;
          reflectedLight.indirectDiffuse*=1.-.8*cavity;
          reflectedLight.indirectSpecular*=1.-.6*cavity;
          totalEmissiveRadiance*=1.-.75*cavity;
          reflectedLight.directDiffuse*=1.-.26*cavity;
          ${wood?`
          // Warm light falling under the dining and reading lamps.
          vec2 delta=sitePoint.xz-(sitePoint.x<0.?vec2(-2.54,-.38):vec2(2.45,3.22));
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(.53,.26,.085)*evening*exp(-dot(delta,delta)*1.3);
          `:''}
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
    apply,
    update(p: number, indoors: number) {
      built.value = smooth(0.554, 0.614, p)
      evening.value = smooth(0.613, 0.653, p)
      inside.value = indoors
    },
    dispose() {
      wallTile.dispose();oakTile.dispose();parquet.dispose()
      field.dispose()
      plaster.dispose()
    },
  }
}
