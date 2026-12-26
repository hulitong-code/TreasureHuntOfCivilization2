// 建设范围按地图坐标计，院落、门位和道路按世界长度计。保留地图生成时的产地半径和地标顺序。
export const initialBuildRadius=6;
export const buildingScale=.75;
export const roadHalfWidth=.19;
export const houseRadius=.75*buildingScale;
export const doorstep=.14*buildingScale;
// 道路不随房屋缩窄。门前须能容下整条路的圆头，并留出少量间隙。
export const houseDoor=Math.max(.95*buildingScale,houseRadius+roadHalfWidth+.01);
export const hallWidth=.92*buildingScale,hallDepth=.86*buildingScale,hallDoor=1.18*buildingScale;
export const homeRadius=.71*buildingScale;
export const villageRadius=1.35*buildingScale,villageDoor=1.36*buildingScale;
export const facilityRadius=1.286*buildingScale,facilityDoor=.85*buildingScale;

export function featureRadius(site,state){
 if(site.kind==='tribe'||site.kind==='village')return villageRadius;
 if((site.kind==='wood'||site.kind==='stone')&&state.facilities?.some(f=>f.site===site))return facilityRadius;
 return site.r??1.45;
}
