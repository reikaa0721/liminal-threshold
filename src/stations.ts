export const stations = [
 {name:'晴海列车', english:'Seaside Express', freq:'82.4', bpm:96, root:62, length:120,
  layers:['海浪','海风','道口铃'], about:'列车开过时，站台上的向日葵齐齐点头。再往前一站，就能看见信里那片海。'},
 {name:'风之丘', english:'Hill of the Wind', freq:'88.6', bpm:100, root:65, length:115.2,
  layers:['草浪','晚风','风铃'], about:'上坡用了整个下午，下坡只要一首歌。把自行车靠在篱笆上，等日落追上来。'},
 {name:'雨夜喫茶', english:'Midnight Café', freq:'93.2', bpm:75, root:63, length:102.4,
  layers:['檐雨','远雷','水滴'], about:'雨把末班车的灯揉成一片橙色。窗台上的猫醒了，给你让出半个座位。'},
 {name:'银河营地', english:'Under the Stars', freq:'101.7', bpm:60, root:57, length:128,
  layers:['湖水','松涛','夜虫'], about:'把船拴好，别让它漂进星星里。夜里醒来，湖面比天空多了一颗月亮。'}
]
export type Note = {x:number,y:number,t:number}
