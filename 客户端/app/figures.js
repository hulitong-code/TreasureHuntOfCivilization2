'use strict';

// 传世文献中的夏代故事分属不同时期。group 用于图鉴分类，ability 和 effect 用于河谷导览。
// url 仅作出处记录，离线客户端不发起网络请求。
window.xiaPeople = [
  {
    id: 'yu', name: '大禹', group: '君主', role: '夏后氏',
    era: '夏初', byline: '疏川入海',
    bio: '相传，禹接续父亲鲧未竟的治水之事。他乘舟渡河，踏泥循山，带领百姓疏通沟渠，让积水流入江河。多年奔走在外，经过家门也未入内。',
    ability: '辨水', effect: '在河道上标出浅滩渡点，查看哪一段能通往对岸。',
    origin: '《史记·夏本纪》',
    url: 'https://zh.wikisource.org/zh-hans/史記/卷002'
  },
  {
    id: 'yi', name: '伯益', group: '人物', role: '山泽之官',
    era: '夏初', byline: '授稻于民',
    bio: '相传，伯益熟悉山林草木，曾与禹、后稷一同治水。洪水退后，低地仍然湿软，禹便让伯益把稻种分给百姓，教人利用湿地耕种。',
    ability: '察林', effect: '标出河谷里的林地，查看哪里有修堤造船所需的木材。',
    // 掌管山泽另见《史记·五帝本纪》 https://zh.wikisource.org/zh-hans/史記/卷001
    origin: '《史记·夏本纪》',
    url: 'https://zh.wikisource.org/zh-hans/史記/卷002'
  },
  {
    id: 'tushan', name: '涂山氏', group: '人物', role: '启之母',
    era: '夏初', byline: '涂山之歌',
    bio: '涂山氏之女是传说中禹的妻子、启的母亲。相传禹南行巡视时，她派人到涂山南坡等候，自己作歌寄托思念。古人把这支歌视作南音的开端。',
    ability: '安居', effect: '定位高岸聚落，查看居民避水迁居时可以落脚的地方。',
    // 禹与启的亲属关系另见《史记·夏本纪》 https://zh.wikisource.org/zh-hans/史記/卷002
    origin: '《吕氏春秋·音初》',
    url: 'https://zh.wikisource.org/zh-hans/呂氏春秋/卷六#音初'
  },
  {
    id: 'houyi', name: '有穷后羿', group: '武将', role: '有穷首领',
    era: '有穷代夏', byline: '逐猎穷石',
    bio: '相传，夏室衰微时，有穷氏的后羿迁到穷石，借助夏人的力量夺取政权。他自恃善射，终日追逐猎物，把政事交给寒浞，最终失去了权位。',
    ability: '望野', effect: '标出河谷间的丘陵，寻找能俯瞰谷地的高处。',
    origin: '《左传·襄公四年》',
    url: 'https://zh.wikisource.org/zh-hans/春秋左氏傳/襄公#襄公四年'
  },
  {
    id: 'mi', name: '靡', group: '武将', role: '夏室旧臣',
    era: '少康复夏', byline: '收聚遗民',
    bio: '靡又称伯靡。相传后羿死后，靡逃到有鬲氏。斟灌、斟寻两地相继失守，他从有鬲氏出发，召集两地流散的旧部，讨灭寒浞，拥立少康。',
    ability: '寻路', effect: '标出连接三处聚落的旧路，查看各地如何往来。',
    // 伯靡之称另见《竹书统笺》卷三 https://zh.wikisource.org/zh-hans/竹書統箋/卷三
    origin: '《左传·襄公四年》',
    url: 'https://zh.wikisource.org/zh-hans/春秋左氏傳/襄公#襄公四年'
  },
  {
    id: 'ai', name: '女艾', group: '人物', role: '少康斥候',
    era: '少康复夏', byline: '探察敌情',
    bio: '相传，少康在纶地聚集夏人，准备夺回故土。他派女艾打探寒浞之子浇的动向，同时派季杼引诱浇的弟弟豷。两路人马各有使命。',
    ability: '探关', effect: '查看关口等受阻地点，查明前路为何无法通行。',
    origin: '《左传·哀公元年》',
    url: 'https://zh.wikisource.org/zh-hans/春秋左氏傳/哀公#哀公元年'
  },
  {
    id: 'zhu', name: '杼', group: '武将', role: '少康之子',
    era: '少康复夏', byline: '设诱破戈',
    bio: '据杜预注，季杼就是少康之子杼。相传，少康派他引诱驻守戈地的豷。父子分头出击，少康在过地击败浇，杼则在戈地击败豷。',
    ability: '相石', effect: '标出石场，查看哪些地方能为修堤筑垒提供石料。',
    // 后杼在戈地取胜见《左传·襄公四年》 https://zh.wikisource.org/zh-hans/春秋左氏傳/襄公#襄公四年
    origin: '《左传·哀公元年》杜预注',
    url: 'https://zh.wikisource.org/zh-hans/春秋左傳正義/卷57'
  }
];
