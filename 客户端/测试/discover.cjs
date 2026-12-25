const assert=require('node:assert/strict');

// 用当前种子计算右键落点。地图状态和探索记录只由勘河人的实际行军更新。
async function discover(page,kind,advance){
 const {generateHomeland}=await import('../源码/homeland-terrain.js');
 const click=s=>page.locator(s).click();
 const root=page.locator('#homeland');
 const seed=await root.getAttribute('data-seed');
 const land=generateHomeland(seed);
 const distance=p=>Math.hypot(p.x-land.hub.x,p.z-land.hub.z);
 const site=land.features.filter(p=>p.kind===kind).sort((a,b)=>distance(a)-distance(b))[0];
 assert.ok(site,seed+' 应有 '+kind+' 产地');
 assert.equal(await root.getAttribute('data-mist'),'1');
 await click('[data-list=units]');await click('[data-locate=unit-1]');
 await click('#camp-home');
 for(let i=0;i<4;i++)await click('#camp-out');
 if(advance)await advance(.1);
 await page.waitForFunction(()=>Number(document.querySelector('#homeland').dataset.camera.split(',')[2])<.42);
 const {camera,scale,width,height}=await root.evaluate(el=>({
  camera:el.dataset.camera.split(',').map(Number),scale:parseFloat(el.style.getPropertyValue('--scale')),
  width:el.clientWidth,height:el.clientHeight
 }));
 // 停在朝向营地的一侧，两地的视距均足以探明产地，又不挡住后续施工按钮。
 const x=site.x,z=site.z+Math.sign(land.hub.z-site.z)*1.9;
 const px=width/2+(x-camera[0])*scale;
 const py=height/2+((z-camera[1])*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale;
 await page.mouse.click(px,py,{button:'right'});
 assert.equal(await root.getAttribute('data-marching'),'1',kind+' 探索行军应已开始');
 if(advance)await advance(40);
 await page.waitForFunction(()=>document.querySelector('#homeland').dataset.marching==='0');
 assert.ok(await page.locator('[data-deposit='+kind+']:visible').count()>0,kind+' 应由实地探索发现');
}

module.exports={discover};
