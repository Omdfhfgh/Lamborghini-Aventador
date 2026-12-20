import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Source geometry: metres, +Y up, +Z forward. Original procedural reconstruction.
const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectDir = path.resolve(webDir, '..');
const scene = new THREE.Scene();
const vehicle = new THREE.Group();
vehicle.name = 'Aventador_LP700_4';
vehicle.userData = { assetVersion: 1, units: 'meters', forward: '+Z', source: 'Original procedural reference reconstruction', wheelbase: 2.7, wheelRadius: 0.35 };
scene.add(vehicle);
const materials = {};
function material(name, color, roughness = 0.4, metalness = 0) {
  const m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness, side: THREE.DoubleSide });
  materials[name] = m;
  return m;
}
const paint = new THREE.MeshPhysicalMaterial({ name: 'Body_Paint', color: '#ec650f', metalness: 0.65, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.13, side: THREE.DoubleSide });
materials.Body_Paint = paint;
const carbon = material('Carbon_Fiber', '#22262b', 0.36, 0.45);
const rubber = material('Tire_Rubber', '#17181a', 0.87);
const rim = material('Rim_Alloy', '#4b4e53', 0.24, 0.92);
const rimEdge = material('Rim_Machined_Edge', '#b5b9be', 0.2, 0.95);
const dark = material('Intake_Black', '#080a0c', 0.8, 0.08);
const grille = material('Grille_Metal', '#34383d', 0.5, 0.82);
const glass = new THREE.MeshPhysicalMaterial({ name: 'Window_Glass', color: '#263b43', metalness: 0.08, roughness: 0.08, transparent: true, opacity: 0.49, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
materials.Window_Glass = glass;
const leather = material('Interior_Leather', '#202126', 0.84);
const stitch = material('Interior_Accent', '#de631b', 0.58);
const brake = material('Brake_Rotor', '#777c81', 0.43, 0.86);
const caliper = material('Brake_Caliper', '#f05b15', 0.33, 0.5);
const engineMetal = material('Engine_Aluminum', '#9b9fa3', 0.32, 0.8);
const red = material('Taillight_Lens', '#640605', 0.21, 0.2);
function lamp(name, color) { const m = material(name, color, 0.18, 0.1); m.emissive.set(color); m.emissiveIntensity = 0.18; return m; }
const headlights = lamp('Headlight_Emission', '#e1f5ff');
const rearLights = lamp('Taillight_Emission', '#ff1515');
const indicatorL = lamp('Indicator_Left_Emission', '#ff8a05');
const indicatorR = lamp('Indicator_Right_Emission', '#ff8a05');
const display = lamp('Dashboard_Display', '#9ed7e4');

function group(name, parent = vehicle, position = [0, 0, 0]) {
  const o = new THREE.Group(); o.name = name; o.position.fromArray(position); parent.add(o); return o;
}
const body = group('BODY_SHELL');
const cabin = group('Interior_Collection');
const detail = group('Exterior_Details');
const engine = group('Engine_Collection');
const lighting = group('Lighting_Collection');
function mesh(name, geometry, mat, parent = body, position = [0, 0, 0]) {
  const o = new THREE.Mesh(geometry, mat); o.name = name; o.position.fromArray(position); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}
function box(name, size, position, mat, parent = body, bevel = 0) {
  // Subtle bevels use chamfered geometry on the major solid parts.
  if (bevel) return roundedBox(name, size, position, mat, parent, bevel);
  return mesh(name, new THREE.BoxGeometry(...size), mat, parent, position);
}
function roundedBox(name, size, position, mat, parent, radius) {
  const [w,h,d] = size, s = new THREE.Shape(), r = Math.min(radius,w/3,h/3);
  s.moveTo(-w/2+r,-h/2); s.lineTo(w/2-r,-h/2); s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);
  s.lineTo(w/2,h/2-r); s.quadraticCurveTo(w/2,h/2,w/2-r,h/2); s.lineTo(-w/2+r,h/2);
  s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r); s.lineTo(-w/2,-h/2+r); s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
  const g = new THREE.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:2,steps:1});
  g.translate(0,0,-(d-2*r)/2); return mesh(name,g,mat,parent,position);
}
function surface(name, rows, mat = paint, parent = body) {
  const positions = [], uvs = [], indices = [];
  const cols = rows[0].length;
  rows.forEach((row,i)=>row.forEach((v,j)=>{ positions.push(...v); uvs.push(j/(cols-1), i/(rows.length-1)); }));
  for(let i=0;i<rows.length-1;i++) for(let j=0;j<cols-1;j++) {const a=i*cols+j;indices.push(a,a+cols,a+1,a+1,a+cols,a+cols+1);}
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();
  return mesh(name,g,mat,parent);
}
function poly(name, vertices, mat = paint, parent = body) {
  const pos=[],uv=[];for(let i=1;i<vertices.length-1;i++) for(const p of [vertices[0],vertices[i],vertices[i+1]]){pos.push(...p);uv.push(p[0]*2,p[2]*2);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return mesh(name,g,mat,parent);
}
function tube(name, points, radius, mat, parent=detail, closed=false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed,'centripetal');
  return mesh(name,new THREE.TubeGeometry(curve,Math.max(8,points.length*5),radius,6,closed),mat,parent);
}
function rod(name, a,b,r,mat,parent=detail,segments=10){
  const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const o=mesh(name,new THREE.CylinderGeometry(r,r,v.length(),segments),mat,parent,new THREE.Vector3(...a).addScaledVector(v,0.5).toArray());o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return o;
}
function torus(name,r,t,position,mat,parent=detail,segments=64){return mesh(name,new THREE.TorusGeometry(r,t,10,segments),mat,parent,position);}
function cyl(name,r1,r2,h,pos,mat,parent=detail,segments=48){return mesh(name,new THREE.CylinderGeometry(r1,r2,h,segments),mat,parent,pos);}
function worldPanel(name,points,mat,parent){parent.updateWorldMatrix(true,false); return poly(name,points.map(p=>parent.worldToLocal(new THREE.Vector3(...p)).toArray()),mat,parent);}
function worldTube(name,points,r,mat,parent){parent.updateWorldMatrix(true,false);return tube(name,points.map(p=>parent.worldToLocal(new THREE.Vector3(...p)).toArray()),r,mat,parent);}

box('Chassis_Carbon_Tub',[1.63,.13,3.64],[0,.21,-.02],carbon,body,.04);
box('Underbody_Aero_Tray',[1.77,.045,4.13],[0,.135,-.05],carbon,body);

// Long, faceted wedge bonnet with two crisp longitudinal creases.
const hoodPivot=group('Hood_Pivot',vehicle,[0,.685,.73]);
const hoodRows=[
  [-.001,2.28,.525,.49],[-.001,2.09,.585,.56],[-.001,1.62,.655,.63],[-.001,1.13,.69,.66],[-.001,.735,.698,.67]
].map(([,z,y,w])=>[[-w,y-.025,z],[-w*.48,y+.012,z],[0,y+.018,z],[w*.48,y+.012,z],[w,y-.025,z]].map(p=>[p[0],p[1]-.685,p[2]-.73]));
surface('Front_Hood',[...hoodRows].reverse(),paint,hoodPivot);
worldPanel('Hood_Inner_Liner',[[-.6,.677,.8],[-.51,.55,2.13],[.51,.55,2.13],[.6,.677,.8]],carbon,hoodPivot);
hoodPivot.userData={axis:'X',openAngle:-0.65,mechanism:'rear-hinged front bonnet'};
// Monocoque nose and black lower splitter.
poly('Nose_Center', [[-.49,.525,2.28],[.49,.525,2.28],[.43,.49,2.362],[-.43,.49,2.362]]);
poly('Front_Central_Intake',[[-.44,.49,2.369],[.44,.49,2.369],[.56,.22,2.388],[.43,.15,2.35],[-.43,.15,2.35],[-.56,.22,2.388]],dark);
for(let k=0;k<7;k++)rod(`Front_Center_Grille_${k}`,[-.48,.20+k*.038,2.391],[.48,.20+k*.038,2.391],.0045,grille);
poly('Front_Splitter', [[-1.0,.15,2.24],[-.56,.13,2.40],[.56,.13,2.40],[1,.15,2.24],[.95,.115,2.08],[-.95,.115,2.08]],carbon);

for(const side of [-1,1]) {
  const S=side<0?'L':'R', x=v=>v*side;
  // Wheel arches are real open surfaces, not black disks laid over a solid body.
  for(const [label,z0,z1,wheelZ,baseWidth] of [['Front',.67,2.255,1.43,.965],['Rear',-2.29,-.75,-1.27,1.015]]){
    const rows=[], lip=[];
    for(let i=0;i<=58;i++){
      const z=z0+(z1-z0)*i/58, dz=z-wheelZ, arc=Math.abs(dz)<.394;
      const lower=arc?.35+Math.sqrt(Math.max(0,.394**2-dz**2)):.215;
      let top=label==='Front'?.68+.055*Math.exp(-(((z-1.43)/.52)**2))-.11*Math.max(0,(z-1.9)/.36):.775-.095*Math.max(0,(-z-1.6)/.69);
      top=Math.max(top,lower+.025);
      const width=baseWidth-(label==='Front'?.055*Math.max(0,(z-1.85)/.405):.025*Math.max(0,(-z-1.9)/.39));
      const inner=label==='Front'?.63:.62;
      rows.push([[x(inner),top-.025,z],[x(width-.11),top+.008,z],[x(width),Math.max(top-.07,lower+.015),z],[x(width+.002),lower,z]]);
      if(arc)lip.push([x(width+.004),lower+.004,z]);
    }
    surface(`${label}_Fender_${S}`,rows,paint);
    tube(`${label}_Arch_Lip_${S}`,lip,.009,paint,body);
    tube(`${label}_Arch_Shadow_${S}`,lip.map(p=>[p[0]-side*.008,p[1]-.016,p[2]]),.008,dark,body);
  }
  // Angular front corner inlet, bumper blades and lamp recess.
  const inlet=[[x(.575),.42,2.33],[x(.905),.46,2.23],[x(.98),.255,2.23],[x(.66),.19,2.34]];
  poly(`Front_Intake_Cavity_${S}`,inlet,dark);
  tube(`Front_Intake_Border_${S}`,[...inlet,inlet[0]],.022,paint,body);
  for(let k=0;k<6;k++)rod(`Front_Grille_${S}_${k}`,[x(.65),.235+k*.028,2.331],[x(.92),.27+k*.027,2.24],.004,grille);
  poly(`Bonnet_Vent_${S}`,[[x(.43),.682,1.33],[x(.62),.661,1.39],[x(.61),.657,1.72],[x(.44),.678,1.66]],dark);
  for(let k=0;k<4;k++)tube(`Bonnet_Vent_Slat_${S}_${k}`,[[x(.45),.684-k*.002,1.40+k*.065],[x(.60),.662-k*.002,1.445+k*.065]],.0035,grille,detail);
  tube(`Bonnet_Crease_${S}`,[[x(.24),.69,.80],[x(.31),.69,1.30],[x(.36),.66,1.88],[x(.41),.57,2.21]],.006,paint,body);
  poly(`Front_Cheek_${S}`,[[x(.94),.51,2.19],[x(1),.32,2.21],[x(.98),.19,2.23],[x(.91),.23,2.28],[x(.87),.44,2.29]]);
  const lampPoly=[[x(.53),.604,2.08],[x(.92),.665,1.79],[x(.91),.575,2.12],[x(.66),.555,2.235]];
  poly(`Headlight_Housing_${S}`,lampPoly,dark,lighting);
  tube(`Headlight_Chrome_Edge_${S}`,[...lampPoly,lampPoly[0]],.006,rimEdge,lighting);
  const junction=[x(.75),.608,2.065];
  tube(`Headlight_Y_Outer_${S}`,[[x(.89),.635,1.91],junction,[x(.64),.582,2.17]],.012,headlights,lighting);
  tube(`Headlight_Y_Inner_${S}`,[junction,[x(.59),.609,2.085]],.010,headlights,lighting);
  const lens=mesh(`Headlight_Projector_${S}`,new THREE.SphereGeometry(.035,16,12),headlights,lighting,[x(.84),.604,2.055]);lens.scale.set(1,.5,1);
  tube(`Front_Indicator_${S}`,[[x(.87),.572,2.14],[x(.68),.554,2.225]],.008,side<0?indicatorL:indicatorR,lighting);
  // Door includes lower skin, upper blade, side glass, seal, handle, mirror and interior panel.
  const door=group(`Door_${S}_Pivot`,vehicle,[x(.82),.68,.62]);
  door.userData={axis:'Z',openAngle:side<0?-1.12:1.12,mechanism:'scissor',side:S};
  const doorPoints=[[x(.844),.685,.605],[x(.905),.665,-.63],[x(.949),.40,-.90],[x(.857),.255,-.66],[x(.86),.265,.60]];
  worldPanel(`Door_${S}_Skin`,doorPoints,paint,door);
  worldPanel(`Door_${S}_Lower_Facet`,[[x(.86),.265,.60],[x(.857),.255,-.66],[x(.949),.40,-.90],[x(.908),.358,-.54],[x(.878),.36,.58]],paint,door);
  worldTube(`Door_${S}_Panel_Seam`,[...doorPoints,doorPoints[0]],.004,dark,door);
  worldTube(`Door_${S}_Shoulder_Crease`,[[x(.85),.62,.59],[x(.919),.61,-.62],[x(.946),.40,-.87]],.006,paint,door);
  const sideWindow=[[x(.834),.714,.56],[x(.677),1.047,-.095],[x(.716),1.057,-.64],[x(.861),.723,-.88]];
  worldPanel(`Side_Window_${S}`,sideWindow,glass,door);
  worldTube(`Window_Seal_${S}`,[...sideWindow,sideWindow[0]],.012,dark,door);
  worldTube(`Window_Frame_${S}`,sideWindow.slice(0,3),.018,paint,door);
  worldTube(`Window_Divider_${S}`,[[x(.714),.981,-.705],[x(.838),.727,-.65]],.009,dark,door);
  worldPanel(`Door_${S}_Interior`,[[x(.817),.65,.56],[x(.845),.64,-.62],[x(.81),.28,-.57],[x(.816),.28,.51]],leather,door);
  worldTube(`Door_${S}_Interior_Accent`,[[x(.81),.51,.45],[x(.834),.48,-.45]],.009,stitch,door);
  worldTube(`Door_Handle_${S}`,[[x(.912),.61,-.43],[x(.921),.61,-.58]],.009,carbon,door);
  worldTube(`Mirror_Arm_${S}`,[[x(.841),.725,.35],[x(1.045),.755,.36]],.022,carbon,door);
  const mirror=group(`Mirror_${S}`,door,[x(.247),.09,-.27]);
  box(`Mirror_${S}_Housing`,[.20,.09,.16],[0,0,0],paint,mirror,.028);
  box(`Mirror_${S}_Glass`,[.165,.058,.006],[0,0,-.085],rimEdge,mirror,.008);
  worldTube(`Mirror_Indicator_${S}`,[[x(1.035),.775,.451],[x(1.145),.775,.451]],.006,side<0?indicatorL:indicatorR,door);
  // Large trapezoidal side cooling duct and sharp sill blade.
  poly(`Side_Intake_Cavity_${S}`,[[x(.922),.67,-.67],[x(.995),.704,-1.0],[x(.989),.38,-1.0],[x(.872),.275,-.68]],dark);
  poly(`Side_Intake_Inner_Fin_${S}`,[[x(.94),.62,-.72],[x(.97),.65,-.95],[x(.96),.405,-.96],[x(.905),.34,-.74]],carbon);
  poly(`Side_Sill_${S}`,[[x(.87),.25,.75],[x(.87),.25,-.75],[x(1.0),.19,-.98],[x(1.0),.145,-.90],[x(.94),.145,.78]],paint);
  tube(`Side_Sill_Carbon_Edge_${S}`,[[x(.96),.14,.79],[x(.97),.14,-.89],[x(1),.18,-1.0]],.017,carbon);
  poly(`Rear_Shoulder_Intake_${S}`,[[x(.75),.795,-1.0],[x(.91),.815,-1.12],[x(.94),.78,-1.58],[x(.73),.768,-1.43]],dark);
  for(let j=0;j<5;j++)box(`Shoulder_Louver_${S}_${j}`,[.18,.017,.026],[x(.835),.797,-1.15-j*.066],carbon);
}
// The distinctive low roof and raked front windscreen.
surface('Roof_Panel',[
  [[-.662,1.055,-.09],[-.34,1.11,-.09],[0,1.126,-.09],[.34,1.11,-.09],[.662,1.055,-.09]],
  [[-.71,1.07,-.44],[-.35,1.13,-.44],[0,1.136,-.44],[.35,1.13,-.44],[.71,1.07,-.44]],
  [[-.70,1.06,-.72],[-.34,1.113,-.72],[0,1.12,-.72],[.34,1.113,-.72],[.70,1.06,-.72]]
].reverse());
surface('Windshield',[
  [[-.808,.708,.64],[-.4,.729,.68],[0,.735,.70],[.4,.729,.68],[.808,.708,.64]],
  [[-.65,1.052,-.075],[-.32,1.099,-.075],[0,1.11,-.075],[.32,1.099,-.075],[.65,1.052,-.075]]
].reverse(),glass);
for(const s of [-1,1]){
  tube(`A_Pillar_${s<0?'L':'R'}`,[[s*.818,.696,.665],[s*.744,.874,.31],[s*.667,1.065,-.088]],.025,paint,body);
  poly(`Rear_Flying_Buttress_${s<0?'L':'R'}`,[[s*.70,1.07,-.69],[s*.735,1.018,-.89],[s*.94,.78,-1.49],[s*.80,.758,-1.63],[s*.607,.89,-1.15]],paint);
  tube(`Roof_Rail_${s}`,[[s*.669,1.063,-.09],[s*.715,1.082,-.43],[s*.706,1.069,-.72]],.015,paint,body);
}
tube('Windshield_Lower_Seal',[[-.81,.707,.646],[0,.735,.708],[.81,.707,.646]],.009,dark);
tube('Windshield_Wiper',[[-.18,.745,.673],[.22,.766,.58],[.59,.79,.52]],.008,carbon);
poly('Rear_Cabin_Window',[[-.56,1.043,-.75],[.56,1.043,-.75],[.62,.835,-1.07],[-.62,.835,-1.07]],glass);
// Front luggage bay and supports, visible with bonnet raised.
box('Front_Luggage_Bay',[1.15,.20,.91],[0,.43,1.19],dark,body,.06);
box('Front_Luggage_Floor',[.99,.03,.73],[0,.42,1.18],leather,body,.04);
for(const s of [-1,1])rod(`Hood_Hinge_${s}`,[s*.53,.56,.70],[s*.53,.67,.77],.013,engineMetal);

// Rear engine: longitudinal V12, twin intake banks, twelve runners and accessories.
box('Engine_Block',[.55,.27,.75],[0,.52,-1.39],engineMetal,engine,.04);
for(const s of [-1,1]){
  const bank=box(`V12_Bank_${s}`,[.22,.12,.70],[s*.20,.72,-1.39],carbon,engine,.025);bank.rotation.z=s*-.13;
  for(let k=0;k<6;k++){
    const z=-1.10-k*.115;
    tube(`Intake_Runner_${s}_${k}`,[[s*.13,.74,z],[s*.30,.75,z],[s*.38,.63,z]],.028,engineMetal,engine);
    rod(`Engine_Cover_Rib_${s}_${k}`,[s*.12,.792,z],[s*.26,.792,z],.005,rimEdge,engine);
  }
  tube(`Exhaust_Header_${s}`,[[s*.30,.47,-1.05],[s*.42,.42,-1.6],[s*.26,.32,-2.05]],.038,engineMetal,engine);
}
box('V12_Center_Cover',[.12,.05,.66],[0,.79,-1.38],paint,engine,.012);
for(const s of [-1,1])rod(`Engine_Cross_Brace_${s}`,[s*.63,.72,-1.04],[-s*.51,.76,-1.82],.022,rimEdge,engine);
const enginePivot=group('Engine_Cover_Pivot',vehicle,[0,.83,-1.03]);
enginePivot.userData={axis:'X',openAngle:.85};
for(const s of [-1,1])worldPanel(`Engine_Cover_Rail_${s}`,[[s*.56,.862,-1.03],[s*.62,.77,-1.91],[s*.52,.756,-1.98],[s*.48,.85,-1.03]],paint,enginePivot);
for(let i=0;i<4;i++){
  const z=-1.08-i*.215, y=.855-i*.028;
  worldPanel(`Engine_Glass_Louver_${i}`,[[-.51,y,z],[.51,y,z],[.55,y-.03,z-.17],[-.55,y-.03,z-.17]],glass,enginePivot);
  worldTube(`Engine_Louver_Frame_${i}`,[[-.53,y-.03,z-.17],[.53,y-.03,z-.17]],.015,carbon,enginePivot);
}
surface('Rear_Deck',[
  [[-.99,.701,-2.01],[-.51,.737,-2.01],[0,.742,-2.01],[.51,.737,-2.01],[.99,.701,-2.01]],
  [[-.98,.65,-2.30],[-.50,.686,-2.30],[0,.69,-2.30],[.50,.686,-2.30],[.98,.65,-2.30]]
].reverse());
box('Rear_Spoiler_Blade',[1.76,.035,.18],[0,.711,-2.20],paint,body,.012);
poly('Rear_Bumper', [[-.99,.64,-2.30],[.99,.64,-2.30],[.99,.43,-2.32],[.78,.25,-2.33],[-.78,.25,-2.33],[-.99,.43,-2.32]],paint);
poly('Rear_Grille', [[-.90,.59,-2.335],[.90,.59,-2.335],[.78,.39,-2.35],[-.78,.39,-2.35]],dark);
for(let i=0;i<39;i++)for(let j=0;j<3;j++){
  const x=-.80+i*.042,z=-2.354,y=.435+j*.045;
  const points=[];for(let k=0;k<7;k++)points.push([x+.023*Math.cos(k*Math.PI/3),y+.023*Math.sin(k*Math.PI/3),z]);
  tube(`Rear_Hex_Grille_${i}_${j}`,points,.0025,grille,detail);
}
for(const s of [-1,1]){
  const S=s<0?'L':'R';
  poly(`Rear_Lamp_Housing_${S}`,[[s*.31,.645,-2.326],[s*.93,.612,-2.326],[s*.90,.531,-2.345],[s*.36,.557,-2.345]],red,lighting);
  for(let i=0;i<3;i++){
    const x=s*(.44+i*.18),y=.595-i*.008;
    tube(`Rear_Y_${S}_${i}`,[[x-s*.047,y+.032,-2.354],[x,y,-2.362],[x-s*.047,y-.027,-2.365]],.009,rearLights,lighting);
    tube(`Rear_Y_Stem_${S}_${i}`,[[x,y,-2.362],[x+s*.09,y-.003,-2.362]],.009,rearLights,lighting);
  }
  tube(`Rear_Indicator_${S}`,[[s*.37,.548,-2.365],[s*.87,.522,-2.365]],.007,s<0?indicatorL:indicatorR,lighting);
}
poly('Rear_Diffuser', [[-.83,.28,-2.355],[.83,.28,-2.355],[.70,.12,-2.38],[-.70,.12,-2.38]],carbon);
for(let i=-3;i<=3;i++)box(`Diffuser_Fin_${i}`,[.018,.12,.40],[i*.22,.18,-2.20],carbon);
const exhaustOutline=[[-.19,.325,-2.384],[.19,.325,-2.384],[.245,.27,-2.384],[.18,.205,-2.384],[-.18,.205,-2.384],[-.245,.27,-2.384],[-.19,.325,-2.384]];
poly('Central_Exhaust_Cavity',exhaustOutline,dark);
tube('Hexagonal_Exhaust_Tip',exhaustOutline,.014,rimEdge);
tube('Exhaust_Center_Divider',[[0,.215,-2.39],[0,.317,-2.39]],.008,engineMetal);
box('Rear_License_Plate',[.31,.079,.012],[0,.486,-2.376],rimEdge,detail,.005);

// Wheels with independent steering knuckles, axles, detailed rotors and split spokes.
for(const [end,z,radius,width] of [['F',1.43,.345,.255],['R',-1.27,.36,.335]])for(const side of [-1,1]){
  const S=side<0?'L':'R',x=side*(end==='F'?.858:.844);
  const steer=group(`Steer_${end}${S}`,vehicle,[x,.35,z]);
  const spin=group(`Wheel_${end}${S}_Spin`,steer);
  steer.userData={axis:'Y',steers:end==='F'};spin.userData={axis:'X',radius};
  // Tire profile is lathed around the axle, producing a flat tread and rounded sidewalls.
  const profile=[new THREE.Vector2(.245,-width/2+.017),new THREE.Vector2(radius-.035,-width/2),new THREE.Vector2(radius-.008,-width/2+.025),new THREE.Vector2(radius,-width/2+.055),new THREE.Vector2(radius,width/2-.055),new THREE.Vector2(radius-.008,width/2-.025),new THREE.Vector2(radius-.035,width/2),new THREE.Vector2(.245,width/2-.017),new THREE.Vector2(.245,-width/2+.017)];
  const tire=mesh(`Tire_${end}${S}`,new THREE.LatheGeometry(profile,80),rubber,spin);tire.rotation.z=Math.PI/2;
  for(const offset of [-.07,0,.07]){
    const groove=torus(`Tread_Channel_${end}${S}_${offset}`,radius+.0005,.0022,[offset,0,0],dark,spin,80);groove.rotation.y=Math.PI/2;
  }
  for(let k=0;k<60;k++){
    const a=k*Math.PI*2/60;
    const p=(off,t)=>[off,(radius+.001)*Math.sin(a+t),(radius+.001)*Math.cos(a+t)];
    rod(`Tread_Sipe_${end}${S}_${k}`,p(-width*.32,-.018),p(width*.32,.018),.0018,dark,spin,4);
  }
  const outer=side*(width/2+.002);
  for(const rr of [.25,.264]){const o=torus(`Rim_Lip_${end}${S}_${rr}`,rr,.009,[outer,0,0],rimEdge,spin);o.rotation.y=Math.PI/2;}
  const barrel=cyl(`Rim_Barrel_${end}${S}`,.255,.255,width*.85,[0,0,0],rim,spin);barrel.rotation.z=Math.PI/2;
  const inner=side*(width/2+.004);
  const face=cyl(`Wheel_Inner_${end}${S}`,.243,.243,.009,[inner,0,0],dark,spin);face.rotation.z=Math.PI/2;
  const rotor=cyl(`Brake_Disc_${end}${S}`,.207,.207,.014,[side*width*.31,0,0],brake,spin);rotor.rotation.z=Math.PI/2;
  // Put the rotor in front of the barrel cap so it remains visible through spokes.
  rotor.position.x=side*(width/2+.008);
  for(let k=0;k<28;k++)for(const rr of [.17,.19]){
    const a=k*Math.PI*2/28+(rr===.17?.07:0);
    const hole=cyl(`Rotor_Drill_${end}${S}_${rr}_${k}`,.004,.004,.001,[side*(width/2+.017),Math.sin(a)*rr,Math.cos(a)*rr],dark,spin,6);hole.rotation.z=Math.PI/2;
  }
  for(let k=0;k<5;k++){
    const a=k*Math.PI*2/5;
    for(const split of [-1,1]){
      const p=(r,t)=>[side*(width/2+.027),Math.sin(a+t)*r,Math.cos(a+t)*r];
      poly(`Split_Spoke_${end}${S}_${k}_${split}`,[p(.047,-.16),p(.12,split*.075-.11),p(.25,split*.16-.065),p(.25,split*.16+.065),p(.115,split*.075+.11),p(.047,.16)],rim,spin);
      rod(`Spoke_Edge_${end}${S}_${k}_${split}`,p(.075,0),p(.244,split*.16),.004,rimEdge,spin);
    }
    const lug=cyl(`Wheel_Lug_${end}${S}_${k}`,.009,.009,.013,[side*(width/2+.044),Math.sin(a)*.047,Math.cos(a)*.047],rimEdge,spin,6);lug.rotation.z=Math.PI/2;
  }
  const hub=cyl(`Hub_${end}${S}`,.034,.034,.024,[side*(width/2+.038),0,0],carbon,spin,32);hub.rotation.z=Math.PI/2;
  const badge=cyl(`Hub_Badge_${end}${S}`,.014,.014,.003,[side*(width/2+.052),0,0],stitch,spin,5);badge.rotation.z=Math.PI/2;
  box(`Brake_Caliper_${end}${S}`,[.058,.175,.075],[side*(width/2+.018),.01,-.18],caliper,steer,.016);
  const sidewall=torus(`Tire_Sidewall_Ridge_${end}${S}`,radius-.035,.002,[side*(width/2+.001),0,0],grille,spin);sidewall.rotation.y=Math.PI/2;
}

// Cockpit with separate sculpted seats, stitch seams, faceted dash and controls.
box('Cabin_Floor',[1.48,.035,1.7],[0,.245,-.08],leather,cabin,.025);
for(const side of [-1,1]){
  const seat=group(`Seat_${side<0?'Driver':'Passenger'}`,cabin,[side*.39,.30,-.31]);
  box('Seat_Base_'+side,[.43,.10,.45],[0,.035,0],leather,seat,.042);
  const back=box('Seat_Back_'+side,[.41,.52,.105],[0,.31,-.22],leather,seat,.043);back.rotation.x=-.14;
  box('Seat_Center_Cushion_'+side,[.27,.045,.35],[0,.095,.01],carbon,seat,.025);
  const pad=box('Seat_Back_Pad_'+side,[.26,.37,.055],[0,.32,-.148],carbon,seat,.025);pad.rotation.x=-.14;
  box('Headrest_'+side,[.26,.15,.11],[0,.63,-.255],leather,seat,.035);
  for(const s of [-1,1]){
    tube(`Seat_Bolster_${side}_${s}`,[[s*.175,.11,.17],[s*.205,.12,-.18],[s*.20,.4,-.18],[s*.12,.62,-.23]],.035,leather,seat);
    tube(`Seat_Stitch_${side}_${s}`,[[s*.17,.15,.16],[s*.18,.17,-.15],[s*.17,.40,-.12],[s*.10,.58,-.18]],.003,stitch,seat);
  }
  for(let i=0;i<4;i++)box(`Seat_Pleat_${side}_${i}`,[.25,.005,.008],[0,.121,-.09+i*.065],leather,seat);
  tube(`Seatbelt_${side}`,[[side*.20,.53,-.23],[side*.21,.13,-.04],[side*.15,.09,.10]],.012,dark,seat);
}
surface('Dashboard_Faceted',[
  [[-.76,.62,.58],[-.45,.70,.58],[0,.68,.58],[.45,.70,.58],[.76,.62,.58]],
  [[-.75,.57,.26],[-.45,.65,.26],[0,.63,.26],[.45,.65,.26],[.75,.57,.26]]
],leather,cabin);
tube('Dash_Accent_Line',[[-.74,.60,.25],[-.47,.64,.24],[0,.61,.25],[.47,.64,.24],[.74,.60,.25]],.006,stitch,cabin);
for(const x of [-.64,-.13,.17,.65]){
  box(`Dashboard_Vent_${x}`,[.15,.065,.045],[x,.626,.257],carbon,cabin,.012);
  for(let i=-2;i<=2;i++)box(`Vent_Slat_${x}_${i}`,[.13,.003,.007],[x,.626+i*.009,.228],rimEdge,cabin);
}
box('Center_Console',[.20,.20,.65],[0,.37,-.02],carbon,cabin,.035);
const screen=box('Infotainment_Screen',[.16,.115,.012],[0,.61,.241],display,cabin,.008);screen.rotation.x=-.28;
for(let i=0;i<4;i++)for(const s of [-1,1])box(`Console_Switch_${s}_${i}`,[.036,.012,.022],[s*.052,.479,.12-i*.067],rimEdge,cabin,.004);
box('Engine_Start_Cover',[.05,.025,.055],[0,.491,-.12],caliper,cabin,.008);
box('Driver_Instrument_Binnacle',[.28,.145,.11],[-.39,.66,.29],carbon,cabin,.025);
box('Driver_Digital_Display',[.238,.096,.005],[-.39,.665,.23],display,cabin,.015);
const steering=group('Steering_Wheel_Pivot',cabin,[-.39,.62,.07]);
steering.userData={axis:'Z',steeringRatio:10};
const steeringMount=group('Steering_Column',steering);steeringMount.rotation.x=-.23;
torus('Steering_Wheel_Leather',.132,.014,[0,0,0],leather,steeringMount,48);
for(const s of [-1,1])rod(`Steering_Spoke_${s}`,[s*.035,0,0],[s*.12,0,0],.015,carbon,steeringMount);
rod('Steering_Lower_Spoke',[0,-.025,0],[0,-.12,0],.018,carbon,steeringMount);
box('Steering_Airbag',[.09,.07,.033],[0,0,.003],leather,steeringMount,.02);
const steeringBadge=cyl('Steering_Badge',.012,.01,.003,[0,0,.024],stitch,steeringMount,5);steeringBadge.rotation.x=Math.PI/2;
for(const s of [-1,1])box(`Paddle_Shifter_${s}`,[.022,.09,.012],[s*.095,.025,.026],rimEdge,steeringMount,.005);
for(const x of [-.43,-.34])box(`Pedal_${x}`,[.05,.08,.02],[x,.30,.43],engineMetal,cabin,.008);
box('Interior_Rearview_Mirror',[.18,.054,.025],[0,.964,.06],carbon,cabin,.009);
box('Interior_Rearview_Glass',[.16,.038,.004],[0,.964,.042],rimEdge,cabin,.004);

// Small badge geometry and panel details.
poly('Nose_Badge',[[0,.553,2.22],[-.025,.553,2.20],[-.019,.564,2.15],[.019,.564,2.15],[.025,.553,2.20]],stitch,detail);
for(const s of [-1,1]){
  const cap=cyl(`Fuel_Cap_${s}`,.056,.056,.004,[s*.995,.62,-1.90],paint,detail,32);cap.rotation.z=Math.PI/2;
  for(const z of [2.18,-2.23]){
    const sensor=mesh(`Parking_Sensor_${s}_${z}`,new THREE.SphereGeometry(.012,10,8),carbon,detail,[s*.87,.32,z]);sensor.scale.set(1,1,.3);
  }
}

// Portable clips; the app drives the same stable pivot nodes directly.
const clips=[];
function rotationClip(name,node,axis,angle){const q0=new THREE.Quaternion(),q1=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis),angle);clips.push(new THREE.AnimationClip(name,1,[new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`,[0,1],[...q0.toArray(),...q1.toArray()]) ]));}
rotationClip('Door_Left_Open',vehicle.getObjectByName('Door_L_Pivot'),[0,0,1],-1.12);
rotationClip('Door_Right_Open',vehicle.getObjectByName('Door_R_Pivot'),[0,0,1],1.12);
rotationClip('Hood_Open',hoodPivot,[1,0,0],-.65);
rotationClip('Engine_Cover_Open',enginePivot,[1,0,0],.85);
rotationClip('Steering_Left',steering,[0,0,1],-2.6);
for(const id of ['FL','FR','RL','RR']){
  const node=vehicle.getObjectByName(`Wheel_${id}_Spin`),times=[0,.25,.5,.75,1],values=[];
  times.forEach(t=>values.push(...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),t*Math.PI*2).toArray()));
  clips.push(new THREE.AnimationClip(`Wheel_${id}_Revolution`,1,[new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`,times,values)]));
}

// Collapse repeated tread, spoke, brake drill and grille detail into material batches.
// Named pivots and independently controlled body parts remain separate GLTF nodes.
function mergeChildren(parent, predicate) {
  const candidates=parent.children.filter(o=>o.isMesh&&predicate(o));
  const byMaterial=new Map();
  for(const child of candidates){const key=child.material.uuid;if(!byMaterial.has(key))byMaterial.set(key,{material:child.material,meshes:[]});byMaterial.get(key).meshes.push(child);}
  for(const [key,batch] of byMaterial){
    if(batch.meshes.length<2)continue;
    const geometries=batch.meshes.map(o=>{o.updateMatrix();const geometry=o.geometry.clone();const unindexed=geometry.index?geometry.toNonIndexed():geometry;return unindexed.applyMatrix4(o.matrix);});
    const merged=mergeGeometries(geometries,false);if(!merged)continue;
    const names=batch.meshes.map(o=>o.name);const result=new THREE.Mesh(merged,batch.material);result.name=`${parent.name}_Detail_${key.slice(0,5)}`;result.userData.constituents=names;result.castShadow=true;result.receiveShadow=true;parent.add(result);
    for(const child of batch.meshes){parent.remove(child);child.geometry.dispose();}
    geometries.forEach(g=>g.dispose());
  }
}
vehicle.traverse(node=>{if(node.name.startsWith('Wheel_')&&node.name.endsWith('_Spin'))mergeChildren(node,()=>true);});
vehicle.traverse(node=>{if(node.name.startsWith('Steer_'))mergeChildren(node,o=>o.name.startsWith('Rotor_Drill_'));});
mergeChildren(detail,o=>o.name.startsWith('Rear_Hex_Grille_'));

globalThis.FileReader = class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(data=>{this.result=data;this.onloadend?.();});}
  readAsDataURL(blob){blob.arrayBuffer().then(data=>{this.result=`data:${blob.type};base64,${Buffer.from(data).toString('base64')}`;this.onloadend?.();});}
};
await fs.mkdir(path.join(webDir,'public/models'),{recursive:true});
const raw=await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips,onlyVisible:true});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const document=await io.readBinary(new Uint8Array(raw));
// Embedded original PNG microtextures keep the asset self-contained.
const texturesDir=path.join(projectDir,'Textures');await fs.mkdir(texturesDir,{recursive:true});
let seed=124975;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
for(const [name,matName] of [['carbon-weave','Carbon_Fiber'],['leather-grain','Interior_Leather']]){
  const n=256,data=Buffer.alloc(n*n*3);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const weave=((Math.floor(x/8)+Math.floor(y/8))%2)?Math.sin((x%8)/8*Math.PI):Math.sin((y%8)/8*Math.PI);
    const c=name==='carbon-weave'?140+weave*70+random()*12:185+random()*60;
    const i=(y*n+x)*3;data[i]=data[i+1]=data[i+2]=Math.round(c);
  }
  const png=await sharp(data,{raw:{width:n,height:n,channels:3}}).png().toBuffer();
  await fs.writeFile(path.join(texturesDir,`${name}.png`),png);
  const tex=document.createTexture(name).setImage(png).setMimeType('image/png');
  const m=document.getRoot().listMaterials().find(m=>m.getName()===matName);m?.setBaseColorTexture(tex);
}
const output=await io.writeBinary(document);
await fs.writeFile(path.join(webDir,'public/models/Lamborghini_Aventador.glb'),output);
await fs.writeFile(path.join(projectDir,'Lamborghini_Aventador.glb'),output);
let triangles=0,objects=0;const names=[];vehicle.traverse(o=>{objects++;names.push(o.name);if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
const bounds=new THREE.Box3().setFromObject(vehicle), dimensions=bounds.getSize(new THREE.Vector3());
const manifest={generated:new Date().toISOString(),source:'scripts/generate-model.mjs',objects,triangles,bytes:output.length,dimensions:dimensions.toArray(),animations:clips.map(c=>c.name),materials:Object.keys(materials),nodes:names,coordinateSystem:{up:'+Y',forward:'+Z',units:'metres'}};
await fs.writeFile(path.join(projectDir,'Documentation/asset-manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({...manifest,nodes:`${names.length} named nodes`},null,2));
