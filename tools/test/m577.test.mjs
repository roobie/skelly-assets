import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {buildM577,m577Sources,projectDatum,referenceRegistration,wheelCrownGaps,railBodyClearance} from '../m577-review.mjs';
import {solid,meeting} from './pieces.mjs';
import {evaluateJsonnet} from '../jsonnet/index.mjs';
import {toModelFrame} from '../packages/thing-core/src/frame.ts';

const root=resolve(import.meta.dirname,'../..'),source=m577Sources();
const rows=Object.fromEntries(source.rows.map(r=>[r.id,r]));
const sites=source.placements.m577_apc.sites;
const pieces=row=>JSON.parse(row.parts[0].params.pieces);
const placedSolids=(_rows,p)=>JSON.parse(evaluateJsonnet(`local k=import 'models/vehicles/kit.libsonnet'; [k.moved(${p.mirror?'k.far(q)':'q'},${JSON.stringify(p.at)}) for q in ${JSON.stringify(pieces(rows[p.part]))}]`,root));
const cache=new Map();
const fitting=id=>{if(!cache.has(id))cache.set(id,placedSolids(rows,sites.find(s=>s.id===id)));return cache.get(id);};
const meet=(a,b,step=0.01)=>{const m=meeting(a,b,step);return {touch:m.touches,overlap:m.overlaps};};
let built;
before(async()=>{
  const dir=mkdtempSync(join(tmpdir(),'m577-export-test-'));
  try {built=await buildM577(dir);} finally {rmSync(dir,{recursive:true,force:true});}
});

test('separate greybox has sixteen rigid rows and twenty-four uniquely named fittings',()=>{
  assert.equal(source.rows.length,16);assert.equal(sites.length,24);
  assert.equal(new Set(sites.map(s=>s.id)).size,24);
  assert.ok(sites.every(s=>rows[s.part]));
  assert.deepEqual(sites.filter(s=>s.part==='m577_apc_tyre').map(s=>s.id),['front_tyre_near','front_tyre_far','rear_tyre_near','rear_tyre_far']);
  assert.ok(sites.find(s=>s.id==='cab_door').mirror,'illustrated door is on -z only');
  assert.equal(sites.filter(s=>s.part==='m577_apc_cab_door').length,1);
  assert.equal(source.placements.m577_apc.forward,'+x');
  assert.ok(source.rows.every(r=>r.voxelGrain===source.spec.grain));
});

test('reference ratios derive wheelbase and overhangs without claiming a surveyed metre scale',()=>{
  const {spec:s}=source,r=s.reference,m=s.metresPerPixel;
  assert.equal(s.wheel.radius*2,r.scale.nominalWheelDiameterM);
  assert.ok(Math.abs((s.axles[0]-s.axles[1])/(s.wheel.radius*2)-(r.side.rearWheel[0]-r.side.frontWheel[0])/r.scale.wheelDiameterPx)<1e-10);
  assert.ok(Math.abs(s.front-s.axles[0]-(r.side.frontWheel[0]-r.side.noseTip[0])*m)<1e-10);
  assert.ok(Math.abs(s.axles[1]-s.rear-(r.side.rearBody[0]-r.side.rearWheel[0])*m)<1e-10);
  assert.ok(r.kind.includes('not a surveyed'));assert.equal(r.uncertain.length,4);
  assert.ok(s.half*2>s.wheel.radius*2*2,'broad, low body');
});

test('all four static tyres clear the actual source hull, chassis, nose, door and panels',()=>{
  const obstacles=sites.filter(p=>['hull','chassis','nose','cab_door','side_panel_near','side_panel_far'].includes(p.id)).flatMap(p=>fitting(p.id));
  for(const p of sites.filter(p=>p.part==='m577_apc_tyre'))assert.equal(meet(fitting(p.id),obstacles,0.02).overlap,false,p.id);
  // Explicit negative fixture: a lowered hull must penetrate the front tyre.
  const tyre=fitting('front_tyre_near'),bad=placedSolids(rows,{...sites.find(p=>p.id==='hull'),at:[0,-0.15,0]});
  assert.equal(meet(tyre,bad,0.02).overlap,true);
});

test('tyres seat on their flat covers, spindle ends seat on axles, and all four axes coincide',()=>{
  for(const name of ['front','rear'])for(const side of ['near','far']){
    const t=sites.find(p=>p.id===`${name}_tyre_${side}`),d=sites.find(p=>p.id===`${name}_wheel_disc_${side}`);
    assert.deepEqual(t.at,d.at);assert.equal(t.mirror,d.mirror);
    assert.equal(meet(fitting(t.id),fitting(d.id)).touch,true,t.id);
    assert.equal(meet(fitting(d.id),fitting(`${name}_axle`)).touch,true,d.id);
    assert.ok(Math.abs(Math.min(...fitting(t.id).map(p=>solid(p).min[1])))<1e-9);
  }
});

test('body, optics, door, roof track/carriage/hatch and weapon envelopes have supporting contact',()=>{
  for(const [a,b] of [['hull','chassis'],['nose','hull'],['glazing','nose'],['cab_door','hull'],['side_panel_near','hull'],['side_panel_far','hull'],['roof_rail','hull'],['turret_carriage','roof_rail'],['roof_hatch','hull'],['roof_turret','turret_carriage'],['roof_guns','roof_turret'],['nose_turret','nose'],['nose_guns','nose_turret']]){
    assert.equal(meet(fitting(a),fitting(b),0.02).touch,true,`${a} / ${b}`);
  }
});

test('rail running path clears the source hull and only its four stand-off feet seat on the armour',()=>{
  const rail=fitting('roof_rail'),hull=fitting('hull');
  const feet=rail.filter(p=>/^(roof_foot|rear_foot)_/.test(p.id)),path=rail.filter(p=>!feet.includes(p));
  assert.equal(feet.length,4);assert.equal(path.length,28);
  assert.equal(meet(path,hull,0.01).overlap,false);
  assert.equal(meet(path,hull,0.01).touch,false,'running path must have air clearance, not just no penetration');
  for(const foot of feet){
    assert.equal(meet([foot],hull,0.005).touch,true,`${foot.id}: floating hull mount`);
    assert.equal(meet([foot],hull,0.005).overlap,false,`${foot.id}: bracket should seat on the surface`);
    assert.equal(meet([foot],path,0.005).touch,true,`${foot.id}: detached rail mount`);
  }
  const bad=placedSolids(rows,{...sites.find(p=>p.id==='roof_rail'),at:[0.20,0,0]}).filter(p=>!/^(roof_foot|rear_foot)_/.test(p.id));
  assert.equal(meet(bad,hull,0.01).overlap,true,'forward-shifted bend must reproduce the roof-corner clipping failure');
});

test('exported rail path clears the hull even under conservative solid boxes, with a clipping negative fixture',()=>{
  const clearance=railBodyClearance(built);assert.ok(clearance.passes,JSON.stringify(clearance));
  assert.equal(clearance.path.length,28);assert.equal(clearance.mountsExcluded.length,4);
  const bad=structuredClone(built);bad.placements.m577_apc.sites.find(p=>p.id==='roof_rail').at[0]+=0.20;
  assert.equal(railBodyClearance(bad).passes,false);
});

test('production export agrees per solid with independently read source dimensions and frame',()=>{
  assert.equal(built.models.length,16);
  for(const row of source.rows){
    const model=built.metadata[row.id],entry=built.models.find(m=>m.id===row.id);
    const body=model.parts.body;assert.equal(body.collision.length,pieces(row).length,row.id);
    for(const [i,piece] of pieces(row).entries()){
      const p=solid(piece),corners=[];
      for(const x of [p.min[0],p.max[0]])for(const y of [p.min[1],p.max[1]])for(const z of [p.min[2],p.max[2]])corners.push(toModelFrame('+x',[x,y,z]));
      const want={min:[0,1,2].map(a=>Math.min(...corners.map(c=>c[a]))),max:[0,1,2].map(a=>Math.max(...corners.map(c=>c[a])))};
      for(const end of ['min','max'])for(let a=0;a<3;a++)assert.ok(Math.abs(body.collision[i][end][a]-want[end][a])<=source.spec.grain*2,`${row.id}/${piece.id} ${end}[${a}]`);
    }
    assert.ok(body.massKg>0);assert.ok(body.collision.length>0);assert.equal(body.voxelGrain,source.spec.grain);
    assert.equal(entry.taxonomy.category,'vehicle-parts');assert.ok(entry.taxonomy.tags.setting.includes('sci-fi'));
  }
});

test('exported tyre crowns retain at least 1.5 voxels of clearance, with a lowered-hull negative fixture',()=>{
  const gaps=wheelCrownGaps(built);assert.equal(gaps.length,4);assert.ok(gaps.every(g=>g.passes),JSON.stringify(gaps));
  const bad=structuredClone({...built,rows:undefined,models:undefined});bad.placements.m577_apc.sites.find(p=>p.id==='hull').at[1]-=0.12;
  assert.ok(wheelCrownGaps(bad).some(g=>!g.passes));
});

test('camera convention preserves the production frame and camera registration remains labelled provisional',()=>{
  assert.deepEqual(projectDatum([0,0,0],[90,0,40,250,250],false),[250,250]);
  const a=projectDatum([1,1,0],[90,0,40,250,250],false);assert.ok(Math.abs(a[0]-210)<1e-9);assert.ok(Math.abs(a[1]-210)<1e-9);
  const registration=referenceRegistration(source.spec);
  for(const f of [registration.side,registration.quarter]){
    assert.ok(Number.isFinite(f.rmsPx) && f.rmsPx<15,'registration sanity only, not a silhouette acceptance gate');
    assert.ok(f.points.every(p=>p.predicted.every(Number.isFinite)));
  }
  assert.ok(registration.limitations.includes('not a silhouette'));
});

test('canonical placement aggregation includes the separate vehicle without adding unsupported articulation',()=>{
  assert.ok(sites.every(s=>!('joint'in s)&&!('parent'in s)));
  const index=readFileSync(join(root,'models/vehicles/index.libsonnet'),'utf8');
  const placements=readFileSync(join(root,'models/vehicles/placements.libsonnet'),'utf8');
  assert.ok(index.includes("import 'models/vehicles/m577_apc.libsonnet'"));assert.ok(placements.includes("'m577_apc': import 'm577_apc.placements.libsonnet'"));
  assert.equal(built.exportedPlacements.sites.length,sites.length);
  for(const [i,p] of sites.entries())assert.deepEqual(built.exportedPlacements.sites[i],{...p,at:toModelFrame('+x',p.at)});
  assert.ok(!readFileSync(join(root,'models/vehicles/apc.libsonnet'),'utf8').includes('m577'));
});
