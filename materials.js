// Procedural PBR textures and material factory for Three.js r160.
(() => {
const VR = window.VR = window.VR || {};
VR.blank = new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
VR.blank.needsUpdate = true;

VR.quality = {
  low: {tex:256,shadow:1024,aniso:2,pixel:1},
  medium: {tex:512,shadow:2048,aniso:8,pixel:1.25},
  high: {tex:768,shadow:2048,aniso:12,pixel:1.5}
};

VR.hash = (x,y) => { const s=Math.sin(x*127.1+y*311.7)*43758.5453; return s-Math.floor(s); };
VR.pnoise = (x,y,p) => {
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  const X=((xi%p)+p)%p,Y=((yi%p)+p)%p,X1=(X+1)%p,Y1=(Y+1)%p;
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=VR.hash(X,Y),b=VR.hash(X1,Y),c=VR.hash(X,Y1),d=VR.hash(X1,Y1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
};
VR.pfbm = (x,y,p,o=5) => {
  let sum=0,amp=0.5,freq=1;
  for(let i=0;i<o;i++){sum+=amp*VR.pnoise(x*freq,y*freq,p*freq);amp*=0.5;freq*=2;}
  return sum;
};
VR.terr = (x,z) => Math.sin(x*0.018)*Math.cos(z*0.022)*9
  +Math.sin((x+z)*0.05)*2.5+Math.cos(x*0.007+z*0.011)*6;

VR.makePBR = options => {
  const N=options.res,P=options.period||4,total=N*N;
  const height=new Float32Array(total),rough=new Float32Array(total);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const i=y*N+x,u=x/N*P,v=y/N*P;
    height[i]=VR.pfbm(u,v,P,5);
    rough[i]=VR.pfbm(u+31.7,v+9.2,P,3);
  }
  let min=Infinity,max=-Infinity;
  for(const value of height){min=Math.min(min,value);max=Math.max(max,value);}
  const range=Math.max(max-min,1e-6);
  for(let i=0;i<total;i++) height[i]=(height[i]-min)/range;

  const canvas=()=>{const c=document.createElement('canvas');c.width=c.height=N;return c;};
  const canvases={a:canvas(),n:canvas(),r:canvas(),o:canvas()},images={};
  for(const key in canvases) images[key]=canvases[key].getContext('2d').createImageData(N,N);
  const palette=options.colors,K=palette.length;
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const i=y*N+x,d=i*4;
    const c=palette[Math.min(K-1,Math.floor(height[i]*K))];
    images.a.data.set([c[0],c[1],c[2],255],d);
    const rv=Math.round((options.rough[0]+(options.rough[1]-options.rough[0])*rough[i])*255);
    images.r.data.set([rv,rv,rv,255],d);
    const ao=Math.round((0.55+0.45*height[i])*255);
    images.o.data.set([ao,ao,ao,255],d);
    const left=height[y*N+(x-1+N)%N],right=height[y*N+(x+1)%N];
    const up=height[((y-1+N)%N)*N+x],down=height[((y+1)%N)*N+x];
    const nx=(left-right)*options.bump*4,ny=(up-down)*options.bump*4,L=Math.hypot(nx,ny,1);
    images.n.data.set([
      Math.round((nx/L*0.5+0.5)*255),Math.round((ny/L*0.5+0.5)*255),
      Math.round((0.5/L+0.5)*255),255
    ],d);
  }
  for(const key in canvases) canvases[key].getContext('2d').putImageData(images[key],0,0);
  const texture=(c,isColor)=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=isColor?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=options.aniso||1;return t;};
  return {albedo:texture(canvases.a,true),normal:texture(canvases.n,false),
    rough:texture(canvases.r,false),ao:texture(canvases.o,false)};
};

const textureSetCache = new Map();
VR.buildSets = (res,aniso) => {
  const cacheKey = res + ':' + aniso;
  if (textureSetCache.has(cacheKey)) return textureSetCache.get(cacheKey);
  const sets = {
    grass:VR.makePBR({res,aniso,period:4,rough:[0.8,0.95],bump:1.0,
      colors:[[38,84,30],[56,112,40],[78,134,52],[100,156,66]]}),
    rock:VR.makePBR({res,aniso,period:4,rough:[0.7,0.95],bump:1.6,
      colors:[[70,72,80],[98,98,108],[124,122,130],[150,146,152]]}),
    sand:VR.makePBR({res,aniso,period:4,rough:[0.85,0.95],bump:0.6,
      colors:[[186,166,112],[206,186,132],[224,204,156]]})
  };
  textureSetCache.set(cacheKey,sets);
  return sets;
};

VR.bake = (material,key,textures,parts) => {
  const t=textures||{};
  const get=(name)=>t[name]||VR.blank;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,VR.U,{
      uTexG:{value:get('g')},uTexR:{value:get('r')},uTexS:{value:get('s')},
      uNrmG:{value:get('ng')},uNrmR:{value:get('nr')},uNrmS:{value:get('ns')},
      uRoughG:{value:get('rg')},uRoughR:{value:get('rr')},uRoughS:{value:get('rs')}
    });
    VR.helpers(shader);
    parts.forEach(part=>VR.patches[part](shader));
  };
  material.customProgramCacheKey=()=>key;
  return material;
};

VR.terrainMaterial = (textures,cel) => VR.bake(
  new THREE.MeshStandardMaterial({roughness:1,metalness:0}),
  'terrain'+(cel?'|cel':''),textures,cel?['terrain','nrm','cel']:['terrain','nrm']);

VR.rockMaterial = (set,cel) => VR.bake(
  new THREE.MeshStandardMaterial({roughness:1,metalness:0}),
  'rock'+(cel?'|cel':''),{g:set.albedo,ng:set.normal,rg:set.rough},
  cel?['rock','nrm','cel']:['rock','nrm']);

VR.waterMaterial = cel => VR.bake(
  new THREE.MeshStandardMaterial({color:0x1d6fa8,roughness:0.06,metalness:0.05,
    transparent:true,opacity:0.85,depthWrite:false}),
  'water'+(cel?'|cel':''),null,cel?['water','cel']:['water']);

VR.foliageMaterial = cel => VR.bake(
  new THREE.MeshStandardMaterial({color:0x3f8a3a,roughness:0.8}),
  'foliage'+(cel?'|cel':''),null,cel?['foliage','cel']:['foliage']);
})();
