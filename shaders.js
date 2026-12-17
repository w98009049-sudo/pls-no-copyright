// shaders.js – GLSL-Definitionen und onBeforeCompile-Patches für Voltrift Royale
// Harte Übergänge über step()/Quantisierung. Parameter live änderbar über VR.U.*.
const VR = window.VR = window.VR || {};

VR.U = {
  uTime:   { value: 0 },
  uWind:   { value: 1 },     // Stärke der Vegetationsbewegung
  uCel:    { value: 0 },     // wird pro Material gesetzt
  uBands:  { value: 4 },     // Farbstufen im Cel-Look
  uSharp:  { value: 4 },     // Triplanar-Schärfe: höher = härtere Grenzen
  uStep:   { value: 3 },     // Stufen der Triplanar-Gewichte: niedriger = gröbere Treppen
  uTile:   { value: 0.09 },  // Texturdichte Welt -> UV
  uWaterY: { value: -4 },    // Wasserspiegel
  uNrmAmt: { value: 0.6 }    // Stärke der triplanaren Normal-Map (0 = aus, 1 = voll)
};

VR.GLSL = {
  common: `
float vhash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){
  vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
  return mix(mix(vhash(i),vhash(i+vec2(1,0)),u.x),mix(vhash(i+vec2(0,1)),vhash(i+vec2(1,1)),u.x),u.y);
}
float terr(vec2 p){return sin(p.x*0.018)*cos(p.y*0.022)*9.0+sin((p.x+p.y)*0.05)*2.5+cos(p.x*0.007+p.y*0.011)*6.0;}
vec3 tri(sampler2D t,vec3 p,vec3 n){
  vec3 w=pow(abs(n),vec3(uSharp));w/=w.x+w.y+w.z;
  w=floor(w*uStep+0.5)/uStep;w/=max(w.x+w.y+w.z,1e-3);
  vec2 cell=floor(p.xz/16.0);
  vec2 off=vec2(vhash(cell),vhash(cell+7.0))*0.5;   // Anti-Kachel: Versatz je Zelle
  return texture2D(t,p.zy*uTile+off).rgb*w.x+texture2D(t,p.xz*uTile+off).rgb*w.y+texture2D(t,p.xy*uTile+off).rgb*w.z;
}`
};

// Triplanare Normal-Map: Tangentenraum je Achse in Weltraum drehen, dann mit harten Gewichten mischen
VR.GLSL.normal = `
vec3 triNormal(sampler2D t,vec3 p,vec3 n){
  vec3 w=pow(abs(n),vec3(uSharp));w/=w.x+w.y+w.z;
  w=floor(w*uStep+0.5)/uStep;w/=max(w.x+w.y+w.z,1e-3);
  vec3 tx=texture2D(t,p.zy*uTile).xyz*2.0-1.0;
  vec3 ty=texture2D(t,p.xz*uTile).xyz*2.0-1.0;
  vec3 tz=texture2D(t,p.xy*uTile).xyz*2.0-1.0;
  vec3 nx=vec3(tx.z*sign(n.x),tx.y,tx.x);
  vec3 ny=vec3(ty.x,ty.z*sign(n.y),ty.y);
  vec3 nz=vec3(tz.x,tz.y,tz.z*sign(n.z));
  return normalize(nx*w.x+ny*w.y+nz*w.z);
}`;

// Gemeinsame Deklarationen für alle gepatchten Materialien
VR.helpers = s => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime;uniform float uWind;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;varying vec3 vWN;
uniform float uTime;uniform float uSharp;uniform float uStep;uniform float uTile;uniform float uWaterY;
uniform sampler2D uTexG;uniform sampler2D uTexR;uniform sampler2D uTexS;
uniform sampler2D uNrmG;uniform float uNrmAmt;
${VR.GLSL.common}
${VR.GLSL.normal}`);
};

VR.patches = {
  // Gelände: harte Biom-Grenzen über Rauschen und Hangneigung
  terrain: s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec3 wn=normalize(vWN);
      float n=vnoise(vWP.xz*0.012);
      vec3 col=tri(uTexG,vWP,wn);
      if(n>0.7&&wn.y>0.62) col=tri(uTexS,vWP,wn);
      if(wn.y<0.62) col=tri(uTexR,vWP,wn);
      if(vWP.y<-2.5) col=tri(uTexS,vWP,wn);
      diffuseColor.rgb=col;`);
  },
  // Triplanare Normal-Map (wird nach normal_fragment_maps gesetzt)
  nrm: s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 gwn=normalize(vWN);
      vec3 tnw=normalize(mix(gwn,triNormal(uNrmG,vWP,gwn),uNrmAmt));
      normal=normalize((viewMatrix*vec4(tnw,0.0)).xyz);`);
  },
  // Fels: reines Triplanar-Albedo
  rock: s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=tri(uTexG,vWP,normalize(vWN));');
  },
  // Wasser: Wellen-Vertices, harter Schaumstreifen an der Uferkante
  water: s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y+=sin(position.x*0.25+uTime*1.3)*0.18+cos(position.z*0.3+uTime)*0.12;`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      float dep=uWaterY-terr(vWP.xz);
      float foam=step(-0.4,dep)*step(dep,0.6)*step(0.45,vnoise(vWP.xz*1.4+uTime*0.6));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.95,0.98,1.0),foam);
      diffuseColor.a=mix(0.85,0.97,foam);`);
  },
  // Vegetation: Wind über Vertex-Shader, stärker oben
  foliage: s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float wph=uTime*1.6+(modelMatrix[3].x+modelMatrix[3].z)*0.3;
      float wgt=max(position.y,0.0)*0.15;
      transformed.x+=sin(wph)*wgt*uWind;transformed.z+=cos(wph*0.8)*wgt*uWind*0.6;`);
  },
  // Cel-Look: Farbstufen und Fresnel-Kanten
  cel: s => {
    s.fragmentShader = 'uniform float uCel;uniform float uBands;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 cl=outgoingLight;
      if(uCel>0.5){
        cl=floor(cl*uBands+0.5)/uBands;
        float fr=1.0-abs(dot(normalize(normal),normalize(vViewPosition)));
        if(fr>0.7) cl*=0.35;
      }
      gl_FragColor=vec4(cl,diffuseColor.a);`);
  }
};