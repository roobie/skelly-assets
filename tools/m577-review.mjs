// Production M577 greybox review. Optional --reference <downloaded image>; original pixels are never pack inputs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { installJsonnetSources } from './sources.mjs';
import { exportPool, exportRecipes, withTaxonomy } from './build.mjs';
import { DEFAULT_CACHE } from './generation.mjs';
import { exportPlacements } from './placements.mjs';
import { buildManifest, manifestJson, readCredits } from './manifest.mjs';
import { modelTaxonomies } from './check-taxonomy.mjs';
import { readVocabulary } from './taxonomy.mjs';
import { buildSite, launchBrowser, openPage, serveSite } from './reviewSite.mjs';

const root=resolve(import.meta.dirname,'..');
export function m577Sources() {
  return JSON.parse(evaluateJsonnet(`{
    spec: import 'models/vehicles/m577_apc.spec.libsonnet',
    rows: import 'models/vehicles/m577_apc.libsonnet',
    placements: {m577_apc:(import 'models/vehicles/placements.libsonnet').m577_apc},
  }`,root));
}
export async function buildM577(out) {
  await installJsonnetSources();
  const [{catalogue},{finishLibrary}]=await Promise.all([import('./packages/thing-authoring-tool/src/content.ts'),import('./packages/thing-authoring-tool/src/exports.ts')]);
  const sources=m577Sources(), ids=new Set(sources.rows.map(r=>r.id)), pool=exportPool(DEFAULT_CACHE);
  let generated;
  try { generated=await exportRecipes({out,tools:['thing'],pool,ids}); } finally {await pool.close();}
  const keys=new Set(generated.models.map(m=>`${m.pack}/${m.id}`));
  const models=withTaxonomy(generated.models,(await modelTaxonomies(root)).filter(m=>keys.has(`${m.pack}/${m.id}`)));
  const placed=exportPlacements({placements:sources.placements,models,vehicleRows:{m577_apc:[...ids]},dependsOn:{},vocabulary:readVocabulary(root),out});
  writeFileSync(join(out,'manifest.json'),manifestJson(buildManifest({models,vehicles:placed.vehicles,files:[...generated.files,...placed.files],credit:readCredits(root),finishes:finishLibrary(catalogue)})));
  const metadata=Object.fromEntries(models.map(m=>[m.id,JSON.parse(readFileSync(join(out,m.pack,'things',`${m.id}.model.json`),'utf8'))]));
  const exportedPlacements=JSON.parse(readFileSync(join(out,models[0].pack,'vehicles','m577_apc.placements.json'),'utf8'));
  return {...sources,models,metadata,exportedPlacements};
}

// Crown-only exported separation is reported independently of the camera fit; full source-solid checks live in tests.
export function wheelCrownGaps({metadata,placements,spec}) {
  const sites=placements.m577_apc.sites, hull=sites.find(p=>p.id==='hull');
  const boxes=metadata[hull.part].parts.body.collision.map(b=>({min:b.min.map((v,i)=>v+[-hull.at[2],hull.at[1],hull.at[0]][i]),max:b.max.map((v,i)=>v+[-hull.at[2],hull.at[1],hull.at[0]][i])}));
  return sites.filter(p=>p.part==='m577_apc_tyre').map(p=>{
    const top=Math.max(...metadata[p.part].parts.body.collision.map(b=>b.max[1]))+p.at[1];
    const lateral=-Math.sign(p.at[2])*(spec.half-0.05);
    const crown=boxes.filter(b=>b.min[0]<=lateral && b.max[0]>=lateral && b.min[2]<=p.at[0] && b.max[2]>=p.at[0]);
    if(!crown.length)throw new Error(`Missing exported crown over ${p.id}`);
    const gapM=Math.min(...crown.map(b=>b.min[1]))-top;
    return {id:p.id,gapM,passes:gapM+1e-7>=spec.grain*1.5};
  });
}

// Only the four named stand-off feet may contact the hull; the whole running path must stay clear.
export function railBodyClearance({rows,metadata,placements,spec}) {
  const sites=placements.m577_apc.sites, rail=sites.find(p=>p.id==='roof_rail'), hull=sites.find(p=>p.id==='hull');
  const atSite=p=>metadata[p.part].parts.body.collision.map(b=>{
    const offset=[-p.at[2],p.at[1],p.at[0]], sign=p.mirror?-1:1;
    return {min:[Math.min(b.min[0]*sign,b.max[0]*sign)+offset[0],b.min[1]+offset[1],b.min[2]+offset[2]],max:[Math.max(b.min[0]*sign,b.max[0]*sign)+offset[0],b.max[1]+offset[1],b.max[2]+offset[2]]};
  });
  const body=atSite(hull), boxes=atSite(rail), pieces=JSON.parse(rows.find(r=>r.id===rail.part).parts[0].params.pieces);
  const mountsExcluded=['roof_foot_near','roof_foot_far','rear_foot_near','rear_foot_far'];
  if(boxes.length!==pieces.length)throw new Error('Rail source/export solid count differs');
  const path=[];
  for(const [i,p] of pieces.entries()) {
    if(mountsExcluded.includes(p.id))continue;
    if(!/^(curve_\d+|roof_run|rear_run)_(near|far)$/.test(p.id))throw new Error(`Unclassified rail solid ${p.id}`);
    const a=boxes[i], gapM=Math.min(...body.map(b=>Math.hypot(...[0,1,2].map(j=>Math.max(0,a.min[j]-b.max[j],b.min[j]-a.max[j])))));
    path.push({id:p.id,gapM});
  }
  if(!path.length)throw new Error('No rail running path to check');
  const minGapM=Math.min(...path.map(p=>p.gapM)), requiredGapM=spec.grain;
  return {minGapM,requiredGapM,passes:minGapM+1e-7>=requiredGapM,mountsExcluded,path,scope:'Conservative static per-solid exported box separation from the hull; mounting feet excluded, not a rail-motion certificate.'};
}

// Analytic camera convention agrees with THREE's [-z,y,x] scene. +yaw sees the reference-visible -z flank.
export function projectDatum([x,y,z],p,perspective) {
  const yaw=p[0]*Math.PI/180, el=p[1]*Math.PI/180;
  const right=-z*Math.cos(yaw)-x*Math.sin(yaw);
  const up=z*Math.sin(yaw)*Math.sin(el)+y*Math.cos(el)-x*Math.cos(yaw)*Math.sin(el);
  const depth=perspective?p[2]+z*Math.sin(yaw)*Math.cos(el)-y*Math.sin(el)-x*Math.cos(yaw)*Math.cos(el):1;
  const scale=perspective?p[3]/depth:p[2], at=perspective?4:3;
  return [p[at]+right*scale,p[at+1]-up*scale];
}
function simplex(fn,start,steps,iterations=1200) {
  const n=start.length; let points=[start,...steps.map((s,i)=>start.map((v,j)=>v+(i===j?s:0)))].map(p=>({p,c:fn(p)}));
  for(let step=0;step<iterations;step++) {
    points.sort((a,b)=>a.c-b.c);
    const mean=start.map((_,j)=>points.slice(0,n).reduce((v,p)=>v+p.p[j],0)/n);
    const trial=f=>{const p=mean.map((v,j)=>v+f*(v-points[n].p[j]));return {p,c:fn(p)};};
    const r=trial(1);
    if(r.c<points[0].c) {const e=trial(2);points[n]=e.c<r.c?e:r;}
    else if(r.c<points[n-1].c) points[n]=r;
    else {
      const c=trial(r.c<points[n].c?0.5:-0.5);
      if(c.c<Math.min(r.c,points[n].c)) points[n]=c;
      else points=points.map((p,i)=>i?{p:p.p.map((v,j)=>(v+points[0].p[j])/2)}:p).map(p=>({...p,c:fn(p.p)}));
    }
  }
  return points.sort((a,b)=>a.c-b.c)[0];
}
export function referenceRegistration(spec) {
  const r=spec.reference, w=spec.wheel, x=spec.axles, outer=-w.z-w.width*0.42;
  const wheels=view=>[
    {id:'frontWheel',at:[x[0],w.radius,-w.z-0.31],uv:r[view].frontWheel},
    {id:'rearWheel',at:[x[1],w.radius,-w.z-0.31],uv:r[view].rearWheel},
    ...['front','rear'].flatMap((name,i)=>['Top','Bottom'].map((end,j)=>({
      id:name+'Wheel'+end,at:[x[i],j?0:w.radius*2,outer],
      uv:view==='quarter'?r.quarter[name+'Wheel'+end]:[r.side[name+'Wheel'][0],r.side[name+'Wheel'][1]+(j?1:-1)*r.scale.wheelDiameterPx/2],
    }))),
  ];
  const side=wheels('side').concat([
    {id:'noseTip',at:[spec.front,spec.nose.tipY,spec.half],uv:r.side.noseTip},
    {id:'noseFoot',at:[spec.nose.footX,spec.nose.footY,spec.half],uv:r.side.noseFoot},
    {id:'cabShoulder',at:[spec.cab,1.62,-spec.half],uv:r.side.cabShoulder},
  ]);
  const quarter=wheels('quarter').concat([
    ...['Near','Far'].flatMap((name,i)=>[
      {id:'nose'+name+'Top',at:[spec.front,spec.nose.tipY,(i?1:-1)*spec.half],uv:r.quarter['nose'+name+'Top']},
      {id:'nose'+name+'Foot',at:[spec.nose.footX,spec.nose.footY,(i?1:-1)*spec.half],uv:r.quarter['nose'+name+'Foot']},
    ]),
    {id:'cabShoulder',at:[spec.cab,1.62,-spec.half],uv:r.quarter.cabShoulder},
  ]);
  const fit=(marks,perspective)=>{
    const bounds=perspective?[[20,80],[0,40],[6,50],[180,2200],[150,450],[50,350]]:[[75,105],[0,20],[35,60],[240,300],[390,450]];
    const cost=p=>{
      if(p.some((v,i)=>v<bounds[i][0]||v>bounds[i][1])) return 1e9+p.reduce((s,v)=>s+v*v,0);
      return marks.reduce((sum,m)=>{const a=projectDatum(m.at,p,perspective);return sum+(a[0]-m.uv[0])**2+(a[1]-m.uv[1])**2;},0);
    };
    const starts=perspective?[[45,17,10,460,330,200],[55,17,13,600,330,210],[65,15,18,850,330,220]]:[[90,6,46,270,420]];
    const steps=perspective?[3,3,2,60,10,10]:[2,2,2,4,4];
    const best=starts.map(p=>simplex(cost,p,steps)).sort((a,b)=>a.c-b.c)[0];
    const points=marks.map(m=>{const predicted=projectDatum(m.at,best.p,perspective);return {...m,predicted,errorPx:Math.hypot(...predicted.map((v,i)=>v-m.uv[i]))};});
    return {perspective,parameters:best.p,rmsPx:Math.sqrt(points.reduce((s,m)=>s+m.errorPx*m.errorPx,0)/points.length),points};
  };
  return {side:fit(side,false),quarter:fit(quarter,true),limitations:'Source-datum camera registration applied to actual GLBs, not a silhouette or whole-vehicle likeness certificate. Scale, width, pose and illustration/prop correspondence remain provisional.'};
}

export async function reviewM577({built='built/m577-apc-review',out='look/m577-apc',reference}={}) {
  built=resolve(built);out=resolve(out);mkdirSync(out,{recursive:true});
  const result=await buildM577(built), registration=referenceRegistration(result.spec), wheelCrowns=wheelCrownGaps(result), railClearance=railBodyClearance(result);
  if(wheelCrowns.some(p=>!p.passes))throw new Error(`Wheel crown clearance failed: ${JSON.stringify(wheelCrowns)}`);
  if(!railClearance.passes)throw new Error(`Rail/body clearance failed: ${JSON.stringify(railClearance)}`);
  const ref=reference?`data:image/webp;base64,${readFileSync(reference).toString('base64')}`:null;
  const site=join(out,'site');buildSite(built,site);const server=await serveSite(site,built);
  let browser,images;
  try {
    browser=await launchBrowser(); const {page,errors}=await openPage(browser,server.origin,'look.html','look');
    images=await page.evaluate(async({registration,ref})=>{
      const THREE=await import('three');
      const {registerModels,loadEntry,stillInstance}=await import('./render.mjs');
      const {makeDrawer,startTile,drawView,groundGrid}=await import('./tile.mjs');
      const {models,vehicles}=await fetch('models.json').then(r=>r.json());registerModels(models);
      const entry=vehicles.find(v=>v.id==='m577_apc'),obj=stillInstance(await loadEntry(entry),entry),drawer=makeDrawer();drawer.stage.add(obj);
      const box=new THREE.Box3().setFromObject(obj),grid=groundGrid(box,0.5),files={};
      const view=(name,d)=>{const {tile,g}=startTile(1000,1,1);drawView(drawer,g,obj,grid,[name,new THREE.Vector3(...d).normalize()],0,0,1000);return tile.toDataURL();};
      for(const [name,d] of [['side',[1,0,0]],['front',[0,0,1]],['three-quarter',[1,0.45,1.1]],['rear-quarter',[-1,0.4,-1.1]],['top',[0,1,0.001]]]) files[name]=view(name,d);
      const track=obj.children.find(p=>p.name==='roof_rail');
      if(!track)throw new Error('Missing rail fitting for close-up');
      for(const [name,d] of [['rear-track-close-up',[1,0.4,-1]],['rail-side-close-up',[1,0.02,0]]]) {
        const {tile,g}=startTile(1000,1,1);drawView(drawer,g,track,grid,[name,new THREE.Vector3(...d).normalize()],0,0,1000);files[name]=tile.toDataURL();
      }
      for(const p of obj.children) if(['roof_turret','roof_guns','nose_turret','nose_guns'].includes(p.name)) p.visible=false;
      files['body-only']=view('body and wheel proportions',[1,0.4,1.1]);for(const p of obj.children)p.visible=true;
      const pair=document.createElement('canvas');pair.width=pair.height=500;const g=pair.getContext('2d');g.fillStyle='white';g.fillRect(0,0,500,500);
      const shots=[];
      for(const name of ['side','quarter']) {
        const fit=registration[name],p=fit.parameters,rad=Math.PI/180,el=p[1]*rad,yaw=p[0]*rad;
        const camera=fit.perspective?new THREE.PerspectiveCamera(2*Math.atan(250/p[3])/rad,1,0.01,1000):new THREE.OrthographicCamera(-250/p[2],250/p[2],250/p[2],-250/p[2],0.01,1000);
        const at=fit.perspective?4:3;
        camera.position.set(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el)).multiplyScalar(fit.perspective?p[2]:40);
        camera.setViewOffset(500,500,250-p[at],250-p[at+1],500,500);camera.lookAt(0,0,0);camera.updateMatrixWorld();
        for(const m of fit.points) {const a=new THREE.Vector3(-m.at[2],m.at[1],m.at[0]).project(camera);const uv=[(a.x+1)*250,(1-a.y)*250];if(Math.hypot(...uv.map((v,i)=>v-m.predicted[i]))>1e-5)throw new Error('Reference/export camera frame disagreement');}
        drawer.renderer.setSize(500,500,false);drawer.renderer.render(drawer.stage,camera);
        const shot=document.createElement('canvas');shot.width=shot.height=500;shot.getContext('2d').drawImage(drawer.renderer.domElement,0,0);shots.push(shot);g.drawImage(shot,0,0);
      }
      files['registered-model-pair']=pair.toDataURL();
      if(ref) {
        const img=new Image();img.src=ref;await img.decode();g.clearRect(0,0,500,500);g.drawImage(img,0,0);files.reference=pair.toDataURL();
        g.globalAlpha=0.5;for(const shot of shots)g.drawImage(shot,0,0);g.globalAlpha=1;files['reference-overlay']=pair.toDataURL();
        g.drawImage(img,0,0);
        for(const fit of [registration.side,registration.quarter]) for(const m of fit.points) {
          g.strokeStyle='#079643';g.beginPath();g.arc(...m.uv,2.5,0,Math.PI*2);g.stroke();
          const [u,v]=m.predicted;g.strokeStyle='#d52626';g.beginPath();g.moveTo(u-3,v);g.lineTo(u+3,v);g.moveTo(u,v-3);g.lineTo(u,v+3);g.stroke();
        }
        files['reference-landmarks']=pair.toDataURL();
      }
      const bounds={min:box.min.toArray(),max:box.max.toArray(),sites:obj.children.length};drawer.renderer.dispose();return {files,bounds};
    },{registration,ref});
    const {png}=await page.evaluate(()=>window.look('m577_apc',512,{views:'review',sites:[]}));images.files.assembly=png;
    if(errors.length)throw new Error(errors.join('\n'));
  } finally {if(browser)await browser.close();server.close();}
  for(const [name,url] of Object.entries(images.files))writeFileSync(join(out,`${name}.png`),Buffer.from(url.split(',')[1],'base64'));
  const report={stage:'silhouette approval before detailing',models:result.models.length,bounds:images.bounds,wheelCrowns,railClearance,registration,reference:result.spec.reference,sourceFrame:'+x forward, +y up, +z near; exported [-z,y,x]'};
  writeFileSync(join(out,'review.json'),JSON.stringify(report,null,2)+'\n');
  writeFileSync(join(out,'review.md'),`# M577 silhouette study\n\nReference-led greybox, not a completed or surveyed film-prop replica. ${result.models.length} models, ${images.bounds.sites} rigid fittings.\n\nNominal tyre diameter ${result.spec.wheel.radius*2} m is an assumption. Wheelbase ${Math.abs(result.spec.axles[0]-result.spec.axles[1]).toFixed(3)} m follows the picked side-view ratio; width, hidden geometry and physical scale remain provisional. No runtime steering, suspension, door/rail movement or weapons.\n\nRear rail running-path clearance: at least ${(railClearance.minGapM*1000).toFixed(0)} mm by conservative exported per-solid boxes. Only the four named stand-off feet contact the hull; source-solid tests separately check their seating and path non-intersection. This is static geometry, not rail-motion validation.\n\nCamera datum RMS: side ${registration.side.rmsPx.toFixed(2)} px; quarter ${registration.quarter.rmsPx.toFixed(2)} px. ${registration.limitations}\n\nOriginal reference: ${result.spec.reference.sourceUrl}\n\nOriginal pixels, when supplied, appear only in this ignored local review folder and never enter the shipped pack.\n`);
  const names=['three-quarter','rear-track-close-up','rail-side-close-up','side','front','body-only','registered-model-pair',...(ref?['reference','reference-overlay','reference-landmarks']:[]),'rear-quarter','top','assembly'];
  writeFileSync(join(out,'index.html'),`<!doctype html><meta charset="utf-8"><title>M577 silhouette study</title><style>body{font:16px system-ui;background:#e8e6e1;margin:24px;max-width:1600px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:18px}figure{margin:0}img{width:100%;height:auto;background:white}</style><h1>M577 APC — silhouette blockout</h1><p>First approval gate: wheel/body proportions, low hull, nose and vision recess. Plain rigid parts; detailing, hidden-side certainty and runtime mechanisms are not complete.</p><p><a href="review.md">Assumptions and review notes</a> · <a href="review.json">Measurements and camera residuals</a> · <a href="${result.spec.reference.sourceUrl}">User-supplied reference</a></p><p>Camera landmark registration is not a likeness certificate. Nominal 1.50 m tyre diameter; scale and width remain hypotheses.</p><section>${names.map(n=>`<figure><h2>${n}</h2><a href="${n}.png"><img src="${n}.png" alt="${n}"></a></figure>`).join('')}</section>`);
  console.log(`M577 review -> ${out}\n${JSON.stringify({models:report.models,bounds:report.bounds,wheelCrowns,railMinGapM:railClearance.minGapM,sideRmsPx:registration.side.rmsPx,quarterRmsPx:registration.quarter.rmsPx},null,2)}`);
  return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const {values}=parseArgs({options:{built:{type:'string'},out:{type:'string'},reference:{type:'string'}}});
  await reviewM577(values);
}
