import * as T from 'three'

// A wrapped horizon spans the far shore. The same profile is sampled by the
// water, without an extra camera, scene traversal or reflection framebuffer.
export const hazeColor = 'mix(vec3(1.18,.83,.52),vec3(.155,.212,.34),night)'
export const bankRadius = `
  float bankRadius(float a) {
    return 164.+13.*sin(5.*a+.3)+6.5*cos(11.*a)+2.8*sin(19.*a);
  }
`
export function shoreline(parent: T.Group, night: T.IUniform<number>, profile: T.Texture) {
  profile.wrapT = T.ClampToEdgeWrapping
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { profile: { value: profile }, night },
    vertexShader: `
    ${bankRadius}
    varying vec2 coord;
    void main(){
      coord=uv;
      vec3 bank=position;
      bank.xz*=(bankRadius(coord.x*6.283185)+114.)/164.;
      bank.y=bank.y*2.6+15.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(bank,1.);
    }`,
    fragmentShader: `
    varying vec2 coord;
    uniform sampler2D profile;
    uniform float night;
    void main(){
     vec4 land=texture2D(profile,coord);
     float inland=smoothstep(.67,.93,cos(coord.x*6.283185));
     if(land.a<.36)discard;
     vec3 haze=mix(vec3(.048,.058,.063),vec3(.021,.033,.059),night);
     float mist=smoothstep(9.,42.,cameraPosition.y);
     vec3 bank=land.rgb*(.88-night*.82)+haze;
     gl_FragColor=vec4(mix(bank,${hazeColor},.17*mist+.56*inland),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
  })
  const shore = new T.Mesh(new T.CylinderGeometry(164, 164, 19, 256, 1, true), material)
  shore.position.y = 7.32
  parent.add(shore)
  return profile
}
