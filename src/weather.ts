import * as T from 'three'
import { bankRadius, hazeColor } from './shoreline'

// Wind travels in world space. Bend in the local frame so every rotated instance
// feels the same gust, with the base anchored and the tip free to move.
export function wind(material: T.Material, time: T.IUniform<number>, kind: 'leaf' | 'wood' | 'grass') {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-gust-' + kind
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    shader.uniforms.breezeTime = time
    shader.vertexShader =
      'uniform float breezeTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   vec3 samplePos=(instanceMatrix*vec4(position,1.)).xyz;
   float phase=dot(root.xz,vec2(.48,.19))-breezeTime*1.65;
   float gust=.46+.34*sin(phase)+.20*sin(phase*.63-breezeTime*.86+root.z*.35);
   float flutter=sin(dot(samplePos,vec3(3.,2.,1.3))-breezeTime*5.);
   float h=max(position.y,0.);
   float bend=h*h*(.002+.006*gust);
   ${kind === 'leaf' ? 'bend+=.044*flutter*gust+.018*sin(9.*breezeTime+position.y*6.);' : ''}
   ${kind === 'grass' ? 'bend=h*(.12+.45*gust+.12*flutter);transformed.y-=bend*bend/max(2.*h,.01);' : ''}
   vec3 offset=vec3(bend,0.,bend*.35);
   transformed+=vec3(dot(offset,instanceMatrix[0].xyz),0.,dot(offset,instanceMatrix[2].xyz))
    /max(.05,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz));
  `,
      )
  }
}

// Phase increases with depth and time, so crests travel toward decreasing
// depth. The short, steeper wave front runs up the beach before draining back.
// Both the sky dome and water sample the same photographed cloud layer.
const cloudField = `
 uniform sampler2D skyMap;
 vec3 cloudSky(vec3 dir,float clock){
   vec2 uv=vec2(.5+atan(dir.z,dir.x)*.15915494-.29+clock*.00029,.5+asin(clamp(dir.y,0.,1.))*.31830989);
   return texture2D(skyMap,uv).rgb*3.2;
 }
`
export const swellVertex = `
 attribute float depthBelow;
 varying float depthM, bedDepth;
 varying vec3 point;
 varying float breaker;
 varying vec2 gradient;
 uniform float tide;
 void main(){
  point=position;
  bedDepth=depthBelow;
  vec2 q=point.xz;
  float d=max(depthBelow,-.35);
  float nearShore=1.-smoothstep(1.2,3.8,d);
  float phase=1.55*tide+min(d,1.5)*7.4+max(0.,d-1.5)*2.3
              +.45*sin(q.x*.42+q.y*.23+.48*tide);
  float crest=.5+.5*sin(phase);
  float surge=sin(tide*.82+d*3.1+q.x*.12);
  float deep=dot(q,vec2(-.29,-.47))+1.55*tide;
  float height=mix(.13*sin(deep),.245*crest*crest-.066,nearShore);
  // Interpolate smooth normals across triangles instead of reflecting each facet.
  gradient=mix(.13*cos(deep)*vec2(-.29,-.47),
    .245*crest*cos(phase)*vec2(sign(q.x)*.37,-.72),nearShore);
  gradient+=.032*cos(q.x*1.25-q.y*.82+tide*2.4)*vec2(1.25,-.82);
  height+=.055*surge+.032*sin(q.x*1.25-q.y*.82+tide*2.4);
  // Cross swell. Deep-water dispersion w² = g k, damped in the shallows.
  float weight=smoothstep(.12,3.2,d);
  for(int i=0;i<5;++i){
    float f=float(i);
    float k=.29*exp2(.68*f);
    float angle=1.18+.63*sin(4.71*f+1.2);
    vec2 dir=vec2(cos(angle),sin(angle));
    float theta=dot(q,dir)*k-sqrt(9.81*k)*tide+f*1.83;
    float amplitude=.175*exp2(-.86*f)*weight;
    height+=amplitude*sin(theta);
    gradient+=amplitude*k*dir*cos(theta);
    point.xz+=dir*amplitude*.48*cos(theta);
  }
  gradient*=.38+.38*nearShore;
  height*=.34+.44*nearShore;
  height*=1.-smoothstep(48.,145.,length(q));
  // Pin the waterline to the same bed triangles as the terrain. Offshore
  // motion is unrestricted, with no crest or horizontal drift on dry ground.
  point.xz=mix(position.xz,point.xz,smoothstep(.35,1.1,depthBelow));
  height*=smoothstep(0.,.27,depthBelow);
  point.y+=height;
  depthM=depthBelow+height;
  breaker=crest*(1.-smoothstep(.35,1.18,d));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
 }`
export const swellFragment = `${cloudField}
${bankRadius}
 varying float depthM, bedDepth;
 varying float breaker;
 varying vec2 gradient;
 varying vec3 point;
 uniform float tide,night;
 uniform sampler2D ripples,weather,profile,villageStrip;uniform vec3 sunRay;
 void main(){
  if(bedDepth<=0. || depthM<=0.) discard;
  vec2 q=point.xz;
  vec2 a=texture2D(ripples,q*vec2(.037,.064)+tide*vec2(.009,-.014)).rg-.5;
  vec2 b=texture2D(ripples,q*vec2(.15,.24)+tide*vec2(-.021,.026)+a*.11).rg-.5;
  vec2 windUV=q*vec2(.022,.058)+vec2(.012,-.026)*tide;
  float gust=texture2D(weather,windUV).r;
  vec2 ripple=texture2D(ripples,vec2(q.x+q.y*.36,q.y)*vec2(.32,.83)+tide*vec2(.074,-.07)).rg-.5;
  vec3 eye=normalize(cameraPosition-point);
  vec3 slope=normalize(vec3(-gradient.x,1.,-gradient.y));
  vec2 micro=(a*.62+b*.47+ripple*.61)*(.64+gust*1.4);
  vec2 swell=texture2D(weather,q*.008+vec2(.006,-.004)*tide).rg-.5;
  micro+=vec2(.018,.031)*cos(dot(q,vec2(1.7,2.4))+tide*2.5+gust*11.+swell.x*8.);
  float offshore=smoothstep(2.,8.,depthM);
  slope.xz*=1.-offshore*.31;
  micro+=vec2(gust-.5,swell.x)*.17;
  micro*=vec2(.35,.58);
  micro*=1.-.57*smoothstep(28.,135.,length(cameraPosition-point));
  vec3 n=normalize(mix(vec3(0.,1.,0.),slope+vec3(micro.x,0.,micro.y),.53-.24*night));
  float fres=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  float d=max(0.,depthM);
  vec3 color=mix(vec3(.159,.191,.138),vec3(.035,.154,.16),smoothstep(0.,1.45,d));
  color=mix(color,vec3(.012,.066,.109),smoothstep(.62,4.8,d));
  float laceNoise=texture2D(weather,q*.31+a*.13+tide*.015).r;
  float churn=a.x*1.7+b.y*1.3+(laceNoise-.5)*1.6;
  d+=.18*churn;
  float lace=1.-smoothstep(.008,.093,d+churn*.16);
  float curl=smoothstep(.71,.93,breaker+.16*churn);
  float wash=(1.-smoothstep(.03,.67,d))*smoothstep(.25,.93,breaker+churn*.58);
  float caps=smoothstep(.24,.43,length(gradient)+.14*(laceNoise-.5))*smoothstep(1.1,2.4,d);
  float foam=.54*caps*smoothstep(.5,.71,laceNoise)+clamp(lace+.57*curl+.57*wash,0.,1.)*smoothstep(.28,.69,laceNoise+b.x*2.+ripple.x*1.3);
  color*=.74+.52*gust+.58*a.y+.42*b.x;
  color*=mix(vec3(1.),vec3(.23,.28,.37),night);
  vec3 reflected=reflect(-eye,n);
  vec3 horizon=mix(vec3(.97,.84,.65),vec3(.26,.29,.41),night);
  vec3 sky=mix(horizon,mix(vec3(.15,.275,.42),vec3(.009,.038,.093),night),1.-exp(-max(0.,reflected.y)*5.));
  sky=mix(sky,cloudSky(reflected,tide),smoothstep(.02,.26,reflected.y)*(.14-.11*night));
  // Intersect reflected rays with the same wooded bank as the visible horizon.
  vec2 ray=normalize(reflected.xz+vec2(.00001));
  float k=dot(ray,q);
  float span=sqrt(max(0.,k*k+164.*164.-dot(q,q)))-k;
  vec2 hit=q+ray*span;
  float radius=bankRadius(atan(hit.x,hit.y));
  span=sqrt(max(0.,k*k+radius*radius-dot(q,q)))-k;
  hit=q+ray*span;
  float y=(.46+span*max(0.,reflected.y)/max(.001,length(reflected.xz)))/19.;
  vec4 land=texture2D(profile,vec2(atan(hit.x,hit.y)*.159155,clamp(y,0.,1.)),2.65);
  land.a*=1.-.56*smoothstep(.67,.93,hit.y/radius);
  vec3 woods=land.rgb*(.82-night*.76)+mix(vec3(.043,.052,.058),vec3(.003,.008,.014),night);
  sky=mix(sky,woods,land.a*(1.-smoothstep(.43,.9,y))*.84);
  color=mix(color,sky,.112+.68*fres);
  // Approximate the waterfront reflection in the same polar coordinates as the bank.
  vec2 townRay=hit+ray*6.;
  float streak=(a.r-b.g)*.004+(laceNoise-.5)*.003;
  vec4 cottages=texture2D(villageStrip,vec2(atan(townRay.x,townRay.y)*.159155+streak,.5));
  float facade=cottages.r*smoothstep(.05,.14,y)*(1.-smoothstep(cottages.g-.08,cottages.g+.05,y));
  float flicker=smoothstep(.4,.94,cottages.b)*smoothstep(.27,.72,laceNoise+.22*churn);
  vec3 reflectedHomes=mix(vec3(.39,.32,.24),vec3(1.,.49,.17)*flicker,night);
  color=mix(color,reflectedHomes,facade*(.1+.18*fres));
  float glint=max(0.,dot(reflected,sunRay));
  color+=vec3(1.,.71,.37)*(1.-night*.94)*(pow(glint,10.)*.82+pow(glint,125.)*1.67+pow(glint,1200.)*12.);
  color=mix(color,vec3(.78,.83,.78)*(1.-night*.81),foam*.32);
  color=mix(color,${hazeColor},smoothstep(158.,325.,length(cameraPosition-point)));
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

// A camera-relative dome shares the ocean's time of day and cloud field.
export function atmosphere(
  noise: T.Texture,
  night: T.IUniform<number>,
  sunRay: T.IUniform<T.Vector3>,
  skyMap: T.Texture,
  tide: T.IUniform<number>,
) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { weather: { value: noise }, night, sunRay, skyMap: { value: skyMap }, tide },
      vertexShader: `
    varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
      fragmentShader: `
   ${cloudField}
   varying vec3 ray;
   uniform float tide;uniform sampler2D weather;uniform vec3 sunRay;
   uniform float night;
   void main(){
    vec3 d=normalize(ray);
    float y=max(d.y,0.);
    vec3 sun=sunRay;
    float mu=max(0.,dot(d,sun));
    float air=1.-exp(-y*(5.+night*11.));
    vec3 horizon=${hazeColor};
    vec3 blue=mix(vec3(.129,.345,.68),vec3(.009,.072,.245),night);
    vec3 sky=mix(horizon,blue,pow(air,.82));
    vec2 uv=d.xz*.084/(y+.055);
    float clouds=texture2D(weather,uv).r*.67+texture2D(weather,uv*3.7).r*.24+texture2D(weather,uv*10.).r*.09;
    float veil=smoothstep(.42,.66,clouds)*smoothstep(.01,.17,y);
    vec3 cloud=mix(vec3(1.12,1.06,.94),mix(vec3(.53,.29,.25),vec3(.052,.113,.219),air),night);
    sky=mix(sky,cloud,veil*.68);
    vec3 plate=cloudSky(d,tide);
    vec3 sunset=mix(vec3(.86,.36,.17),vec3(.17,.26,.4),smoothstep(.02,.38,y));
    sky=mix(sky,plate*mix(vec3(1.),sunset,night),smoothstep(.005,.145,y)*(.65-.44*night));
    sky+=night*pow(mu,9.)*vec3(.64,.181,.045);
    sky+=vec3(1.,.66,.31)*(1.-night*.91)*(pow(mu,9.)*.47+pow(mu,370.)*2.5+smoothstep(.99993,.99998,mu)*15.)*(1.-veil*.75);
    gl_FragColor=vec4(mix(horizon,sky,smoothstep(.0,.055,y)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 999
  return dome
}
