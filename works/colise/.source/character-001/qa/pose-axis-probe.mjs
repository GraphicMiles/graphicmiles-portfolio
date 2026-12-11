import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const qaDir=path.dirname(fileURLToPath(import.meta.url));
const base=path.resolve(qaDir,'..');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(`file://${base}/Character-001.html`,{waitUntil:'load',timeout:120000});
await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('GEOMETRIC PEN STROKES'),{timeout:90000});
const rest=await page.evaluate(()=>window.character001.bones.map(b=>[b.name,b.quaternion.toArray()]));
for(const joint of ['ValveBiped.Bip01_L_Calf_2','ValveBiped.Bip01_L_Thigh_3','ValveBiped.Bip01_L_Forearm_25']){
 for(const axis of ['x','y','z'])for(const sign of [-1,1]){
  const angle=sign*.85,name=`${joint.split('_').slice(2,4).join('-')}-${axis}-${sign<0?'neg':'pos'}`;
  await page.evaluate(({rest,joint,axis,angle})=>{for(const [n,q] of rest)window.character001.setBone(n,q);const q=[0,0,0,Math.cos(angle/2)];q['xyz'.indexOf(axis)]=Math.sin(angle/2);window.character001.setBone(joint,q);window.character001.root.updateMatrixWorld(true);for(const s of window.character001.root.userData.skeletons)s.update()}, {rest,joint,axis,angle});
  await page.waitForTimeout(120);await page.screenshot({path:`${base}/qa/probe-${name}.png`});
 }
}
await page.evaluate(rest=>{for(const [n,q] of rest)window.character001.setBone(n,q);window.character001.root.updateMatrixWorld(true);for(const s of window.character001.root.userData.skeletons)s.update()},rest);
await browser.close();if(errors.length)throw new Error(errors.join('\n'));console.log('Saved 18 controlled knee/hip/elbow axis probes; errors:',errors.length);
