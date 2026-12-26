import * as T from 'three'

export function reflectHorizon(
  glass: T.MeshStandardMaterial,
  sky: T.Texture,
  trees: T.Texture,
  night: T.IUniform<number>,
) {
  // Use the same horizon as the walkthrough windows, including the dusk fade.
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.streetSky = { value: sky }
    shader.uniforms.streetTrees = { value: trees }
    shader.uniforms.streetNight = night
    shader.fragmentShader =
      'uniform sampler2D streetSky,streetTrees; uniform float streetNight;\n' +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      vec3 viewDir=normalize(vViewPosition);
      vec3 reflected=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      float lng=atan(reflected.z,reflected.x)*.159155;
      vec3 skyLight=texture2D(streetSky,vec2(.21+lng,.5+asin(clamp(reflected.y,-1.,1.))*.31831)).rgb;
      vec4 canopy=texture2D(streetTrees,vec2(atan(reflected.x,reflected.z)*.159155,clamp(reflected.y*3.+.11,0.,1.)));
      vec3 skyColor=mix(skyLight,canopy.rgb*.24,canopy.a);
      float shine=.22+.48*pow(1.-abs(dot(normal,viewDir)),3.);
      reflectedLight.indirectSpecular+=skyColor*shine*(1.-.78*streetNight)*smoothstep(-.67,.06,reflected.y);
    `,
      )
  }
}
