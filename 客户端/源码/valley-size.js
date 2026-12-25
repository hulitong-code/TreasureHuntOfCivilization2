// 两种模式共用标称尺寸。正式游戏的东西、南北坐标等距，按连续位置行军。
export const valleySize=Object.freeze({width:240,height:149});
export const metersPerUnit=465,worldPerUnit=1.5;
export function homelandSpan(){
 return {xMax:valleySize.width*worldPerUnit,zMax:valleySize.height*worldPerUnit};
}
export function coordinates({minX,minZ},p){
 return [Math.round((p.x-minX)/worldPerUnit),Math.round((p.z-minZ)/worldPerUnit)];
}

// 独立行军演示仍用原来的交错行布局。
export function valleySpan({width,height}=valleySize){
 return {xMax:(width-1)*Math.sqrt(3),zMax:(height-1)*1.5};
}
