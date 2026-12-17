// Voltrift Royale shader patches for Three.js r160.
const VR = window.VR = window.VR || {};

VR.U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uCel: { value: 0 },
  uBands: { value: 4 }, uSharp: { value: 4 }, uStep: { value: 3 },
  uTile: { value: 0.09 }, uWaterY: { value: -4 }, uNrmAmt: { value: 0.6 }
};

VR.GLSL = {
  common: `
float vhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f);
  return mix(mix(vhash(i),vhash(i+vec2(1.0,0.0)),u.x),
             mix(vhash(i+vec2(0.0,1.0)),vhash(i+vec2(1.0,1.0)),u.x),u.y);
}
float terr(vec2 p) {
  return sin(p.x*0.018)*cos(p.y*0.022)*9.0
       + sin((p.x+p.y)*0.05)*2.5 + cos(p.x*0.007+p.y*0.011)*6.0;
}
vec2 triOffset(vec2 p) {
  vec2 cell = floor(p / 16.0);
  return vec2(vhash(cell), vhash(cell + 7.0)) * 0.5;
}
vec3 tri(sampler2D t, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(max(uSharp, 0.01)));
  w /= max(w.x+w.y+w.z, 1e-4);
  float steps = max(uStep, 1.0);
  w = floor(w*steps+0.5)/steps;
  w /= max(w.x+w.y+w.z, 1e-4);
  vec3 x = texture2D(t, p.zy*uTile + triOffset(p.zy)).rgb;
  vec3 y = texture2D(t, p.xz*uTile + triOffset(p.xz)).rgb;
  vec3 z = texture2D(t, p.xy*uTile + triOffset(p.xy)).rgb;
  return x*w.x + y*w.y + z*w.z;
}
float triValue(sampler2D t, vec3 p, vec3 n) {
  return tri(t,p,n).r;
}
float terrainBiome(vec3 p, vec3 n) {
  float noiseBiome = vnoise(p.xz*0.012);
  if (p.y < -2.5 || (noiseBiome > 0.7 && n.y > 0.62)) return 2.0;
  if (n.y < 0.62) return 1.0;
  return 0.0;
}
`,
  normal: `
vec3 triNormal(sampler2D t, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(max(uSharp,0.01)));
  w /= max(w.x+w.y+w.z,1e-4);
  float steps = max(uStep,1.0);
  w = floor(w*steps+0.5)/steps;
  w /= max(w.x+w.y+w.z,1e-4);
  vec3 tx = texture2D(t,p.zy*uTile+triOffset(p.zy)).xyz*2.0-1.0;
  vec3 ty = texture2D(t,p.xz*uTile+triOffset(p.xz)).xyz*2.0-1.0;
  vec3 tz = texture2D(t,p.xy*uTile+triOffset(p.xy)).xyz*2.0-1.0;
  vec3 nx = vec3(tx.z*sign(n.x),tx.y,tx.x);
  vec3 ny = vec3(ty.x,ty.z*sign(n.y),ty.y);
  vec3 nz = vec3(tz.x,tz.y,tz.z*sign(n.z));
  return normalize(nx*w.x+ny*w.y+nz*w.z);
}
`
};

VR.helpers = shader => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform float uWind;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(transpose(inverse(modelMatrix))) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
uniform float uTime; uniform float uSharp; uniform float uStep; uniform float uTile;
uniform float uWaterY; uniform float uNrmAmt; uniform float uCel; uniform float uBands;
uniform sampler2D uTexG; uniform sampler2D uTexR; uniform sampler2D uTexS;
uniform sampler2D uNrmG; uniform sampler2D uNrmR; uniform sampler2D uNrmS;
uniform sampler2D uRoughG; uniform sampler2D uRoughR; uniform sampler2D uRoughS;
${VR.GLSL.common}
${VR.GLSL.normal}`);
};

VR.patches = {
  terrain: shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 wn = normalize(vWN);
      float vBiome = terrainBiome(vWP,wn);
      vec3 col = tri(uTexG,vWP,wn);
      if (vBiome > 0.5 && vBiome < 1.5) col = tri(uTexR,vWP,wn);
      if (vBiome > 1.5) col = tri(uTexS,vWP,wn);
      diffuseColor.rgb = col;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      float terrainRough = triValue(uRoughG,vWP,normalize(vWN));
      float roughBiome = terrainBiome(vWP,normalize(vWN));
      if (roughBiome > 0.5 && roughBiome < 1.5) terrainRough = triValue(uRoughR,vWP,normalize(vWN));
      if (roughBiome > 1.5) terrainRough = triValue(uRoughS,vWP,normalize(vWN));
      float roughnessFactor = roughness * terrainRough;`);
  },
  nrm: shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 gwn = normalize(vWN);
      float normalBiome = terrainBiome(vWP,gwn);
      vec3 mappedN = triNormal(uNrmG,vWP,gwn);
      if (normalBiome > 0.5 && normalBiome < 1.5) mappedN = triNormal(uNrmR,vWP,gwn);
      if (normalBiome > 1.5) mappedN = triNormal(uNrmS,vWP,gwn);
      vec3 blendedN = normalize(mix(gwn,mappedN,clamp(uNrmAmt,0.0,1.0)));
      normal = normalize((viewMatrix*vec4(blendedN,0.0)).xyz);`);
  },
  rock: shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb = tri(uTexG,vWP,normalize(vWN));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      'float roughnessFactor = roughness * triValue(uRoughG,vWP,normalize(vWN));');
  },
  water: shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += sin(position.x*0.25+uTime*1.3)*0.18 + cos(position.z*0.3+uTime)*0.12;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float depth = uWaterY - terr(vWP.xz);
      float foam = step(-0.4,depth)*step(depth,0.6)*step(0.45,vnoise(vWP.xz*1.4+uTime*0.6));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.95,0.98,1.0),foam);
      diffuseColor.a = mix(0.85,0.97,foam);`);
  },
  foliage: shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float windPhase = uTime*1.6 + (modelMatrix[3].x+modelMatrix[3].z)*0.3;
      float windWeight = max(position.y,0.0)*0.15;
      transformed.x += sin(windPhase)*windWeight*uWind;
      transformed.z += cos(windPhase*0.8)*windWeight*uWind*0.6;`);
  },
  cel: shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (uCel > 0.5) {
        outgoingLight = floor(outgoingLight*max(uBands,1.0)+0.5)/max(uBands,1.0);
        float fresnelEdge = 1.0-abs(dot(normalize(normal),normalize(vViewPosition)));
        if (fresnelEdge > 0.7) outgoingLight *= 0.35;
      }
      #include <opaque_fragment>`);
  }
};
