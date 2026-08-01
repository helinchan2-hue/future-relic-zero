// ============================================================
// js/3d/inspect/content-birthday.js — 小满生日房 · 调查内容包
// 由 inspect.js 核心按 envId==='birthday' 加载（原 inspect.js ITEMS 原样抽离，
// 行为不得回归；flags 前缀 bd_ 与既有存档兼容）。
//
// 内容包契约（所有 content-<envId>.js 共用）：
//   envId         环境 id（与 environments.js / world3d.SIDE_SPACES 一致）
//   flagPrefix    存档 flags 前缀：<p>_state / <p>_inv_<id> / <p>_anom_<id>
//   fallbackState 状态差分文本的兜底键（bd: 'waiting' / hp: 'alert'）
//   items         物件表（id 与房间侧 inspectables 固定一致）：
//                   name 就近提示名 / title 面板标题 /
//                   body 初见叙事（字符串或 { <state>: 文本 } 差分）/
//                   detail 观察追加（可差分）/ anomaly 异常描述（null=无标记按钮，
//                   某状态为 null 则该状态不出按钮）/ actions 按钮组
//                   （observe/mark/record/play-voice）/ focus 相机兜底参数
//   keyItems      关键物件：全部「加入证据记录」且语音态后 → done.state
//   voice         { file, volume, fromState, toState, toast } 语音触发态迁移
//   done          { file, volume, toast, state } 完成态 + 尾音
//   ambient       { file, volume } 环境声循环（exit 停止）
//   initialState(ctx) 可选：无存档时的初始态（如已归档 R-12 → 'dawn'）
// ============================================================

const ITEMS = {
  cake: {
    name: "奶油蛋糕",
    title: "没切完的蛋糕",
    body: "奶油上用果酱写着「小满生日快乐」，字迹工整，是大人的手笔。蛋糕缺了一小块——不是刀切的，是被人用手指蘸过的痕迹。蜡烛快要燃尽了。她等了很久。",
    detail: "托盘边缘有一圈干涸的奶渍，烛油滴在桌布上，凝成一小片硬壳。烛芯烧得很短——它被点燃之后，就没有人吹灭过。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [-0.55, 1.3, -0.35], look: [-0.55, 0.86, -1.1] },
  },
  map: {
    name: "手绘地图",
    title: "儿童画的城市地图",
    body: {
      waiting: "一张儿童画的大陆，街区用蜡笔涂成不同的颜色，河流弯弯曲曲穿过城市。右上角画着一颗红星，旁边歪歪扭扭地标注：「爸爸工作的地方」。",
      voiced: "一张儿童画的大陆，街区用蜡笔涂成不同的颜色。右上角的红星标注着「爸爸工作的地方」——刚才那一瞬间，红星好像亮了一下。",
      done: "儿童画的大陆还在，街区、河流都还是蜡笔的颜色。只有那颗红星变了：它在纸面上一明一灭，发出不属于任何颜料的微光。",
    },
    detail: "地图的折痕已经起毛，四个角被胶带补过。她经常用手指沿着上面的道路划线——有一道被摸得最多的路线，终点正是那颗红星。",
    anomaly: {
      done: "红星变成了一个异常光点。它不在任何一层颜料上，也不像反光——像是地图本身在标记一个已经不存在的坐标。",
    },
    actions: ["observe", "mark", "record"],
    focus: { pos: [-1.1, 1.35, -1.7], look: [-1.1, 1.35, -2.72], radius: 1.0 },
  },
  photo: {
    name: "相框照片",
    title: "一家三口的照片",
    body: {
      waiting: "书架中层的相框斜靠着，里面是一家三口：爸爸、妈妈，还有被抱在中间的小满。三个人都在笑。照片有些年头了，边角微微泛黄。",
      voiced: "相框里的妈妈和小满还在笑，可爸爸的位置变成了细密的噪点，像被水泡过的旧胶片，空出一个人形的轮廓。",
      done: "噪点已经凝固。爸爸的位置彻底安静下来，成为一个轮廓清晰的空白——照片上的人还在笑，旁边留着他的形状。",
    },
    detail: {
      waiting: "相框玻璃擦得很干净，只有右下角有一枚小小的指纹，高度属于一个孩子。她应该经常把它拿下来看。",
      voiced: "那些噪点不是污渍。凑近看，它们在极缓慢地流动，像信号不好的屏幕——整张照片，只有爸爸的那一块在流动。",
    },
    anomaly: {
      voiced: "爸爸的位置数据缺失。不是褪色，也不是划痕——是这一段影像被谁从照片里取走了。",
      done: "爸爸的位置数据缺失。不是褪色，也不是划痕——是这一段影像被谁从照片里取走了。",
    },
    actions: ["observe", "mark", "record"],
    focus: { pos: [1.35, 1.25, -1.5], look: [2.1, 1.05, -1.5] },
  },
  bracelet: {
    name: "记忆腕带",
    title: "儿童记忆腕带",
    body: {
      waiting: "一根细细的织物腕带，缀着一块指甲盖大的小方块。是儿童款的记忆手环，外观做得像普通手绳，一点也不像科技产品。",
      voiced: "细细的织物腕带缀着一块小方块。刚才起，小方块开始一明一灭地微闪，频率很慢，像睡着了的呼吸。",
      done: "小方块的微闪停在了半明半暗之间，像一句没有说完的话。腕带安静地躺在桌上，等她回来把它戴回去。",
    },
    detail: "腕带内侧绣着一个「满」字，针脚歪歪扭扭——是大人照着孩子的描红，一针一针缝上去的。",
    anomaly: {
      waiting: "这块小方块没有任何指示灯，可你靠近时，它有极轻微的温度变化。这不在这款儿童设备的出厂参数里。",
      voiced: "小方块在以固定的节奏微闪，像某种应答。可它在回应的信号源，不在这个房间里。",
      done: "小方块在以固定的节奏微闪，像某种应答。可它在回应的信号源，不在这个房间里。",
    },
    actions: ["observe", "mark", "record"],
    focus: { pos: [-0.6, 1.2, 0.05], look: [-0.5, 0.84, -0.6] },
  },
  hairpin: {
    name: "星星发卡",
    title: "椅子上的发卡",
    body: "一枚星形的小发卡，端端正正地摆在椅子边缘。她把它摘下来，放在一伸手就能够到的地方。",
    detail: "发卡的星星尖上蹭着一点蜡笔的颜色。她大概是画画的时候嫌它硌头，顺手摘下来的。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [-0.6, 0.95, 0.6], look: [-0.6, 0.5, -0.05] },
  },
  terminal: {
    name: "平板终端",
    title: "未接通的视频通话",
    body: {
      waiting: "平板斜立在桌面上，屏幕还亮着。视频通话界面停在「正在呼叫 爸爸…」，计时的数字还在往上走。没有人挂断它。",
      voiced: "屏幕上的呼叫界面蒙上了一层规律的干扰条纹，计时数字还在走。「正在呼叫 爸爸…」——这条呼叫，已经等不到应答了。",
      done: "干扰条纹平息了，屏幕暗了大半。「正在呼叫 爸爸…」的字样还留在那里，像一句被时间冻住的问话。",
    },
    detail: "通话记录里有一条未发送的语音留言，录制时间是今天晚上。留言旁边，被小手点了一颗星星标记。",
    anomaly: null,
    actions: ["observe", "play-voice", "record"],
    focus: { pos: [0.4, 1.3, -0.2], look: [0.4, 0.92, -0.85] },
  },
  calllog: {
    name: "旧通讯器",
    title: "一部旧通讯器",
    body: "一部旧款通讯器，压在书架下层。最后一通呼出记录停在三天前，呼出对象只有一个字：「家」。未接通。",
    detail: "往前翻记录，几乎每个深夜都有一通呼出。多数未接通；接通的那几通，时长都不超过一分钟。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [1.4, 0.9, -1.9], look: [2.1, 0.55, -1.9] },
  },
  backpack: {
    name: "紫色书包",
    title: "靠在墙角的书包",
    body: "一只紫色的小书包靠在墙边，拉链上挂着一只布做的小熊。书包口没有拉严，露出一本摊开的作业本。",
    detail: "作业本最新的一页是造句练习：「我的爸爸」。句子只写了一半——「我的爸爸会修好城市里的」，后面的格子空着。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [0.7, 0.95, 2.25], look: [0.7, 0.3, 1.6] },
  },
  keycard: {
    name: "旧门禁卡",
    title: "消磁的门禁卡",
    body: "一张爸爸单位的旧门禁卡，边角已经磨圆了。卡片早就消了磁，刷不开任何门——可它被留了下来，端端正正放在桌角。",
    detail: "卡片背面有一行铅笔字，被橡皮擦得只剩凹痕。对着光辨认，像是一串编号的开头：「LY-07——」，后面的笔画断了。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [0.55, 1.2, -0.55], look: [0.55, 0.83, -1.25] },
  },
  "family-drawing": {
    name: "一家三口的画",
    title: "墙上的全家福蜡笔画",
    body: {
      waiting: "后墙上的蜡笔画：三个火柴人手牵着手，底下写着「爸爸 妈妈 我」。只是爸爸那个人的轮廓有些奇怪——线条是虚的，还在极轻地抖动。",
      voiced: "三个火柴人手牵着手，底下写着「爸爸 妈妈 我」。爸爸那道虚线轮廓抖得比刚才厉害了些，像信号里快要站不稳的人影。",
      done: "画上只剩妈妈和小满。爸爸原本站着的地方，纸面平得像从来没有人画过——只有两道牵着的手，空悬在半截。",
    },
    detail: {
      waiting: "你伸手碰了碰那道虚线轮廓。指尖没有蜡笔的颗粒感——那一段线条，不在纸上。",
      done: "消失得很干净，连蜡笔渗进纸纤维的痕迹都没有留下。这不是被擦掉的，是从未存在过。",
    },
    anomaly: {
      waiting: "其中一人的轮廓是虚线，并以固定的频率抖动。儿童的蜡笔画，不会出现这种笔触。",
      voiced: "其中一人的轮廓是虚线，并以固定的频率抖动。儿童的蜡笔画，不会出现这种笔触。",
      done: "那个人消失了。画纸没有任何修改的痕迹，可「爸爸 妈妈 我」的字还在。",
    },
    actions: ["observe", "mark", "record"],
    focus: { pos: [0.7, 1.3, -1.65], look: [0.7, 1.3, -2.72], radius: 1.05 },
  },
  card: {
    name: "画到一半的贺卡",
    title: "没写完的贺卡",
    body: "一张对折的卡纸摊开在桌面上。封面画着蛋糕和星星，里面用蜡笔写着「给爸爸：」——正文只有开头两个字，就停笔了。",
    detail: "「给爸爸」三个字的蜡笔屑还留在纸面上，没有被抹开。她写到一半被叫走了；或者，不知道该怎么往下写。",
    anomaly: null,
    actions: ["observe", "record"],
    focus: { pos: [0.0, 1.25, 0.1], look: [0.0, 0.83, -0.55] },
  },
  window: {
    name: "雨夜的窗",
    title: "窗外的雨夜",
    body: {
      waiting: "玻璃上爬满了雨痕。远处是澜城的楼灯，一格一格亮着，在雨里晕成模糊的光团。她在等的那个方向，是城市深处。",
      voiced: "雨还在下。远处的楼灯一格一格亮着，雨痕把光拉成细长的线。有什么不一样了，可你说不上来是哪一格。",
      done: "雨还在下，楼灯还在——只是远处有一栋楼不见了。天际线空出一块规整的缺口，像被橡皮擦过的画。",
    },
    detail: {
      waiting: "窗台上有一层薄薄的水汽，靠下的位置被小手擦出过一道弧线。她应该在这里趴了很久，看楼下的路。",
      done: "那栋楼没有倒塌的痕迹，没有烟尘。它只是从这条天际线上被抽走了，连同里面所有的窗灯。",
    },
    anomaly: {
      done: "一栋楼从天际线上消失了。对照雨幕中窗灯的分布，那个缺口原本住着几千户人家。",
    },
    actions: ["observe", "mark", "record"],
    focus: { pos: [-1.3, 1.5, 0.3], look: [-2.22, 1.5, 0.3], radius: 1.05 },
  },
};

export default {
  envId: "birthday",
  flagPrefix: "bd",
  fallbackState: "waiting",
  items: ITEMS,
  keyItems: ["cake", "map", "photo", "terminal", "family-drawing", "bracelet"],
  voice: {
    file: "assets/audio/xiaoman-voice.mp3",
    volume: 0.85,
    fromState: "waiting",
    toState: "voiced",
    toast: "房间里有什么变了…",
  },
  done: {
    file: "assets/audio/linyu-whisper.mp3",
    volume: 0.22,
    toast: "你似乎听到了什么……",
    state: "done",
  },
  ambient: { file: "assets/audio/rain-night.mp3", volume: 0.25 },
  initialState: null,
};
