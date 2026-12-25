// 两种模式共享世界坐标跨度。正式游戏只取连续范围，不依赖河谷行军的地块拓扑。
export const valleySize=Object.freeze({width:180,height:120});

export function valleySpan({width,height}=valleySize){
 return {xMax:(width-1)*Math.sqrt(3),zMax:(height-1)*1.5};
}
