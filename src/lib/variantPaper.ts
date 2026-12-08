import type { InterferenceTask, Paper, PaperLevel, Question } from '../types';
import type { AudiencePack } from './audiencePrefs';

/** Mulberry32 deterministic PRNG so any variant paperId can be regenerated verbatim. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne<T>(list: readonly T[], rand: () => number): T {
  return list[Math.floor(rand() * list.length) % list.length];
}

function shuffleWith<T>(list: readonly T[], rand: () => number): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildChoices(
  answer: string,
  pool: readonly string[],
  rand: () => number,
  requiredDistractors: readonly string[] = [],
): string[] {
  const forced = requiredDistractors.filter((x, idx, arr) => x && x !== answer && arr.indexOf(x) === idx).slice(0, 2);
  const restPool = pool.filter((x) => x !== answer && !forced.includes(x));
  const extra = shuffleWith(restPool, rand).slice(0, Math.max(0, 3 - forced.length));
  return shuffleWith([answer, ...forced, ...extra], rand);
}

interface TaskItem {
  label: string;
  phrase: string;
}

interface CountItem {
  answer: string;
  objectPhrase: string;
}

interface AudienceWordbank {
  times: readonly string[];
  people: readonly string[];
  places: readonly string[];
  tasks: readonly TaskItem[];
  counts: readonly CountItem[];
  followups: readonly string[];
  hardNotes: readonly string[];
  titles: Record<PaperLevel, readonly string[]>;
  personQuestionEasy: string;
  personQuestionMulti: string;
  countQuestion: string;
  seedSalt: number;
}

const WORDBANKS: Record<AudiencePack, AudienceWordbank> = {
  general: {
    times: ['周六上午九点', '周日下午两点', '周三早上八点半', '周五下午四点', '周二上午十点半', '周四晚上七点', '周一早上七点五十', '周六下午三点半'],
    people: ['林琳', '陈明', '赵强', '周敏', '吴磊', '张静', '李洋', '王雪'],
    places: ['市图书馆东门', '社区活动中心', '滨江体育公园', '西湖文化广场', '科技馆一楼大厅', '青年创意书店', '城北地铁站口', '人民公园南门'],
    tasks: [
      { label: '整理活动签到表', phrase: '一起整理活动签到表' },
      { label: '核对下周行程单', phrase: '一起核对下周行程单' },
      { label: '布置读书会展板', phrase: '一起布置读书会展板' },
      { label: '彩排合唱节目', phrase: '一起彩排合唱节目' },
      { label: '清点志愿物资', phrase: '一起清点志愿物资' },
      { label: '调试音响设备', phrase: '一起调试音响设备' },
      { label: '分装环保宣传册', phrase: '一起分装环保宣传册' },
      { label: '汇总问卷反馈', phrase: '一起汇总问卷反馈' },
    ],
    counts: [
      { answer: '三盒', objectPhrase: '三盒备用彩笔' },
      { answer: '两箱', objectPhrase: '两箱矿泉水' },
      { answer: '四套', objectPhrase: '四套讲解卡片' },
      { answer: '五本', objectPhrase: '五本记录手册' },
      { answer: '六把', objectPhrase: '六把折叠椅' },
      { answer: '八张', objectPhrase: '八张路线导览图' },
      { answer: '十二份', objectPhrase: '十二份活动折页' },
      { answer: '十五个', objectPhrase: '十五个姓名牌' },
    ],
    followups: [
      '完成后大家顺路去街角面馆吃午饭',
      '结束后还需要在门口合影留念',
      '中途休息十分钟再把工具放回储物间',
      '临走前记得请门卫阿姨锁好侧门',
    ],
    hardNotes: [
      '原本定在周日上午，但因为下雨临时改成了这个时间，大家千万别记错',
      '负责拍照的同伴会晚二十分钟到场，所以先由第一位到达的人领取钥匙',
      '现场同时还有另一场插花沙龙，签到台设在左手边第二张长桌旁',
      '如果天气转凉，记得多带一件薄外套，并且提前五分钟在门口碰头',
    ],
    titles: {
      easy: ['日常提醒', '短途安排', '放学小事', '周末备忘'],
      medium: ['团队集合', '活动通知', '志愿排班', '外出行程'],
      hard: ['临时改期通知', '多线活动调度', '跨区外勤安排', '社区联动计划'],
    },
    personQuestionEasy: '是谁去完成这项安排？',
    personQuestionMulti: '这次安排由谁带头或发起？',
    countQuestion: '需要准备多少物资？',
    seedSalt: 0,
  },
  kids: {
    times: ['今天早上', '吃过午饭', '下午点心时间', '星期六上午', '星期天下午', '周五放学后', '睡完午觉', '晚饭以前'],
    people: ['朵朵', '乐乐', '天天', '果果', '糖糖', '豆豆', '米米', '圆圆'],
    places: ['小公园草坪', '爷爷院子里', '幼儿园活动室', '社区绘本馆', '森林小火车站', '动物园长颈鹿馆', '阳光草莓园', '家里客厅地毯'],
    tasks: [
      { label: '搭积木城堡', phrase: '一起搭积木城堡' },
      { label: '喂长颈鹿吃树叶', phrase: '一起喂长颈鹿吃树叶' },
      { label: '听大象绘本故事', phrase: '一起听大象绘本故事' },
      { label: '摘红红的大草莓', phrase: '一起摘红红的大草莓' },
      { label: '画彩色小风筝', phrase: '一起画彩色小风筝' },
      { label: '玩彩虹滑滑梯', phrase: '一起玩彩虹滑滑梯' },
      { label: '捡落叶做书签', phrase: '一起捡落叶做书签' },
      { label: '分香甜的小饼干', phrase: '一起分香甜的小饼干' },
    ],
    counts: [
      { answer: '两根', objectPhrase: '两根脆胡萝卜' },
      { answer: '三个', objectPhrase: '三个黄色气球' },
      { answer: '四块', objectPhrase: '四块动物饼干' },
      { answer: '五颗', objectPhrase: '五颗甜甜的大草莓' },
      { answer: '六片', objectPhrase: '六片金色银杏叶' },
      { answer: '两本', objectPhrase: '两本恐龙绘本' },
      { answer: '三面', objectPhrase: '三面小红旗' },
      { answer: '五个', objectPhrase: '五个彩色皮球' },
    ],
    followups: [
      '玩完以后大家一起洗手吃切好的哈密瓜',
      '临走前把玩具整齐放回蓝色收纳箱里',
      '结束后还可以和玩偶小熊拍一张开心合影',
      '回家路上大家一起唱了一首欢快的拍手歌',
    ],
    hardNotes: [
      '本来想在阳台上画水彩画，后来大家觉得去那里玩更开心就换了地方',
      '林老师还特意提醒大家排好小队伍，不推不挤，每人牵好小伙伴的手',
      '妈妈提前往小书包里放了一瓶温水和一条干净小手帕',
      '太阳快落山的时候爷爷会在门口招手接小朋友一起回家',
    ],
    titles: {
      easy: ['快乐小事', '动物伙伴', '玩具时间', '点心小记'],
      medium: ['周末游玩', '绘本故事', '公园探险', '果园采摘'],
      hard: ['森林秋游', '城堡派对', '生日惊喜', '乐园大冒险'],
    },
    personQuestionEasy: '是哪个小朋友去的？',
    personQuestionMulti: '是哪个小朋友带着小伙伴一起玩的？',
    countQuestion: '一共准备了多少东西？',
    seedSalt: 131,
  },
  student: {
    times: ['周二课间', '周三下午四点半', '周四上午第二节课', '周五放学后', '下周一中午十二点半', '周六上午九点', '周日下午两点', '周一早读结束后'],
    people: ['小林', '子涵', '思琪', '嘉豪', '周航', '许哲', '林悦', '阿杰'],
    places: ['实验楼三楼', '艺术楼二楼排练厅', '图书馆一楼咖啡角', '田径场北门检录处', '科创中心四楼报告厅', '体育馆南广场', '物理办公室', '教学楼后墙橱窗'],
    tasks: [
      { label: '核对合唱曲目乐谱', phrase: '一起核对合唱曲目乐谱' },
      { label: '调试显微镜与玻片', phrase: '一起调试显微镜与玻片' },
      { label: '彩排航模答辩演示', phrase: '一起彩排航模答辩演示' },
      { label: '布置科普黑板报', phrase: '一起布置科普黑板报' },
      { label: '主持英语角话题讨论', phrase: '一起主持英语角话题讨论' },
      { label: '搬运校运会补给水', phrase: '一起搬运校运会补给水' },
      { label: '整理社团招新报名表', phrase: '一起整理社团招新报名表' },
      { label: '完成博物馆探究任务卡', phrase: '一起完成博物馆探究任务卡' },
    ],
    counts: [
      { answer: '两台', objectPhrase: '两台教学显微镜' },
      { answer: '三块', objectPhrase: '三块备用航模电池' },
      { answer: '四道', objectPhrase: '四道探究任务卡' },
      { answer: '五个', objectPhrase: '五个训练篮球' },
      { answer: '六分钟', objectPhrase: '六分钟答辩倒计时牌' },
      { answer: '八份', objectPhrase: '八份物理实验报告' },
      { answer: '十二张', objectPhrase: '十二张英语话题卡' },
      { answer: '十五箱', objectPhrase: '十五箱运动饮用水' },
    ],
    followups: [
      '结束后记得把器材清洗擦干并放回指定柜子登记',
      '下午四点大家统一乘坐地铁安全返回学校',
      '班主任会在群里核对各组签到照片和总结笔记',
      '临走前由值日同学检查门窗并关闭多媒体电源',
    ],
    hardNotes: [
      '原定安排在周六上午，因为大巴调度和天气变化临时改到了这个时间',
      '千万别走到原来的西门看台，新通知要求全部同学直接到新地点集合',
      '同班负责拍照的同学会晚十分钟到达，先由组长领取钥匙并清点人数',
      '展示结束后需把器材交回签到台登记，切勿直接带回班级储物柜',
    ],
    titles: {
      easy: ['课间任务', '社团借物', '值日提醒', '班级备忘'],
      medium: ['实验分组', '社团彩排', '英语角活动', '学科竞赛准备'],
      hard: ['科技节答辩', '研学临时改期', '校运会排班', '跨班联合活动'],
    },
    personQuestionEasy: '是哪位同学去办这件事？',
    personQuestionMulti: '本次校园活动由哪位同学带头组织？',
    countQuestion: '活动涉及多少数量或物资？',
    seedSalt: 263,
  },
  adult: {
    times: ['周三上午十点', '周四下午两点', '下周二早上七点四十', '周五上午十点半', '今天下午三点前', '周六早上八点', '周三晚上九点十五分', '周一上午十点十分'],
    people: ['陈静', '刘涛', '韩冰', '宋洁', '顾峰', '郑凯', '周敏', '梁辰'],
    places: ['总部六楼玻璃会议室', '苏州园区客户大楼', '东翼二楼宴会厅外', '研发中心八楼应急会议室', '市民之家二楼不动产专窗', '虹桥高铁站候车厅', '市中心体检中心', '一楼物业管家台'],
    tasks: [
      { label: '核对季度预算表', phrase: '一起核对季度预算表' },
      { label: '做客户报价演示', phrase: '一起做客户报价演示' },
      { label: '完成支付系统压测校验', phrase: '一起完成支付系统压测校验' },
      { label: '核验不动产产权材料', phrase: '一起核验不动产产权材料' },
      { label: '回访两位重点客户', phrase: '一起回访重点客户' },
      { label: '寄出盖章商务协议', phrase: '一起寄出盖章商务协议' },
      { label: '排查阳台防水漏水点', phrase: '一起排查阳台防水漏水点' },
      { label: '对接峰会嘉宾同传设备', phrase: '一起对接峰会嘉宾同传设备' },
    ],
    counts: [
      { answer: '两份', objectPhrase: '两份纸质合作协议' },
      { answer: '三份', objectPhrase: '三份季度预算表' },
      { answer: '四卷', objectPhrase: '四卷加厚防水胶带' },
      { answer: '五轮', objectPhrase: '五轮系统压测校验单' },
      { answer: '六项', objectPhrase: '六项产权核验材料' },
      { answer: '四项', objectPhrase: '四项基础体检项目' },
      { answer: '十份', objectPhrase: '十份会议纪要简报' },
      { answer: '二十套', objectPhrase: '二十套同传耳机' },
    ],
    followups: [
      '会后再把修订版同步发给法务同事归档备案',
      '办完手续别忘了顺路去一楼窗口打印完税凭证',
      '散场后由行政同事统一清点设备放回充电箱',
      '确认无误后需在工单系统提交上线总结报告',
    ],
    hardNotes: [
      '原计划安排在前一天下午，因对方航班延误及审批调整临时改到了这个时间',
      '注意本次不在原来的五楼工位区，全部参会人员需直接前往新地点签到',
      '对接客户原件的同事会提前十分钟到场，请务必携带身份证与加盖公章的副本',
      '现场同时有另一场跨部门评审，签到与资料交接统一在右手边服务台办理',
    ],
    titles: {
      easy: ['职场备忘', '生活预约', '文件寄送', '客户跟进'],
      medium: ['项目评审', '商务差旅', '预算核对', '家庭事务'],
      hard: ['峰会临时调度', '上线应急值守', '跨区业务办理', '多方协同通知'],
    },
    personQuestionEasy: '这项事务由谁负责？',
    personQuestionMulti: '本次安排由谁牵头负责？',
    countQuestion: '需要准备或核验多少数量？',
    seedSalt: 401,
  },
};

function buildVariantInterference(
  seed: number,
  rand: () => number,
  audience: AudiencePack,
): InterferenceTask {
  const mode = Math.abs(seed) % 3;
  if (audience === 'kids') {
    if (mode === 0) {
      const a = 2 + Math.floor(rand() * 4);
      const b = 1 + Math.floor(rand() * 4);
      return { kind: 'math', prompt: `请心算：${a} + ${b} = ?`, answer: a + b };
    }
    if (mode === 1) {
      const d1 = 1 + Math.floor(rand() * 8);
      let d2 = 1 + Math.floor(rand() * 8);
      if (d2 === d1) d2 = (d2 % 8) + 1;
      return { kind: 'reverse', prompt: `请倒序输入数字：${d1} ${d2}`, answer: `${d2}${d1}` };
    }
    const n = 2 + Math.floor(rand() * 8);
    return {
      kind: 'parity',
      prompt: `请判断奇偶：${n} 是奇数还是偶数？`,
      answer: n % 2 === 0 ? '偶数' : '奇数',
      choices: ['奇数', '偶数'],
    };
  }

  if (mode === 0) {
    const a = 11 + Math.floor(rand() * 8);
    const b = 3 + Math.floor(rand() * 6);
    const c = 2 + Math.floor(rand() * 7);
    return {
      kind: 'math',
      prompt: `请心算：${a} - ${b} + ${c} = ?`,
      answer: a - b + c,
    };
  }
  if (mode === 1) {
    const d1 = 1 + Math.floor(rand() * 9);
    let d2 = 1 + Math.floor(rand() * 9);
    if (d2 === d1) d2 = (d2 % 9) + 1;
    let d3 = 1 + Math.floor(rand() * 9);
    if (d3 === d2) d3 = (d3 % 9) + 1;
    return {
      kind: 'reverse',
      prompt: `请倒序输入数字：${d1} ${d2} ${d3}`,
      answer: `${d3}${d2}${d1}`,
    };
  }
  const n = 15 + Math.floor(rand() * 70);
  const answer = n % 2 === 0 ? '偶数' : '奇数';
  return {
    kind: 'parity',
    prompt: `请判断奇偶：${n} 是奇数还是偶数？`,
    answer,
    choices: ['奇数', '偶数'],
  };
}

const VARIANT_ID_RE = /^variant-(?:(general|kids|student|adult)-)?(easy|medium|hard)-(\d+)$/;
const VARIANT_QID_RE = /^(variant-(?:(?:general|kids|student|adult)-)?(?:easy|medium|hard)-\d+)-q([1-5])$/;

export function isVariantPaperId(id: string | undefined): boolean {
  return Boolean(id && VARIANT_ID_RE.test(id));
}

export function createVariantSeed(prevSeed?: number): number {
  const raw = Math.floor(Date.now() % 900000) + 100000 + Math.floor(Math.random() * 997);
  return prevSeed !== undefined && raw === prevSeed ? raw + 1 : raw;
}

/** Generate a fresh, deterministic listening paper tailored to level + audience pack. */
export function generateVariantPaper(
  level: PaperLevel,
  seed: number = createVariantSeed(),
  audience: AudiencePack = 'general',
): Paper {
  const normalizedSeed = Math.abs(Math.floor(seed)) || 100001;
  const wb = WORDBANKS[audience] ?? WORDBANKS.general;
  const levelSalt = level === 'easy' ? 17 : level === 'medium' ? 53 : 97;
  const rand = mulberry32(normalizedSeed ^ levelSalt ^ wb.seedSalt);

  const time = pickOne(wb.times, rand);
  const person = pickOne(wb.people, rand);
  const companion = pickOne(
    wb.people.filter((p) => p !== person),
    rand,
  );
  const place = pickOne(wb.places, rand);
  const task = pickOne(wb.tasks, rand);
  const count = pickOne(wb.counts, rand);
  const followup = pickOne(wb.followups, rand);
  const hardNote = pickOne(wb.hardNotes, rand);
  const scenarioTitle = pickOne(wb.titles[level], rand);

  const cancelledTime = pickOne(
    wb.times.filter((t) => t !== time),
    rand,
  );
  const cancelledPlace = pickOne(
    wb.places.filter((p) => p !== place),
    rand,
  );
  const templateIdx = Math.floor(rand() * 4);
  const requiredTimeDistractors: string[] = [];
  const requiredPlaceDistractors: string[] = [];

  let passage: string;
  if (level === 'easy') {
    if (templateIdx % 2 === 0) {
      passage = `${time}，${person}去${place}${task.phrase}，需要带${count.objectPhrase}。`;
    } else {
      passage = `${person}打算去${place}${task.phrase}，约好在${time}出发，记得带上${count.objectPhrase}。`;
    }
  } else if (level === 'medium') {
    if (templateIdx === 0) {
      // 模板 A：顺叙通知体
      passage = `${time}，${person}约了同伴${companion}，在${place}碰头。他们先${task.phrase}，并准备好${count.objectPhrase}，${followup}。`;
    } else if (templateIdx === 1) {
      // 模板 B：人物先导倒装体
      passage = `${person}和${companion}计划${task.phrase}，这次把时间定在了${time}，地点选在${place}，提前要准备好${count.objectPhrase}，${followup}。`;
    } else if (templateIdx === 2) {
      // 模板 C：改期/换地点修正体（自动将作废原信息加入干扰项）
      if (normalizedSeed % 2 === 0) {
        requiredTimeDistractors.push(cancelledTime);
        passage = `原本定在${cancelledTime}的安排临时改期了，最新时间改到了${time}。届时由${person}带着${companion}在${place}碰头，${task.phrase}，并准备好${count.objectPhrase}，${followup}。`;
      } else {
        requiredPlaceDistractors.push(cancelledPlace);
        passage = `原本约在${cancelledPlace}碰头，因为场地临时调整改到了${place}。${time}，${person}会同${companion}准时到场，${task.phrase}，提前带好${count.objectPhrase}，${followup}。`;
      }
    } else {
      // 模板 D：对话转述体
      passage = `刚才${companion}打电话转告，请${person}带队在${time}赶到${place}，提前备好${count.objectPhrase}，到那儿先${task.phrase}，${followup}。`;
    }
  } else {
    if (templateIdx === 0) {
      // 困难模板 A：顺叙通知 + 干扰细节
      passage = `通知大家一下，${time}，由${person}带队，和${companion}一起在${place}集合。${hardNote}。到场后先${task.phrase}，同时清点好${count.objectPhrase}，${followup}。`;
    } else if (templateIdx === 1) {
      // 困难模板 B：人物先导倒装 + 改期修正体
      requiredTimeDistractors.push(cancelledTime);
      passage = `这次${task.label}由${person}牵头，${companion}负责协助，大家先记好要带${count.objectPhrase}。注意时间原本定在${cancelledTime}，因为临时调整已经改到了${time}，地点在${place}。${hardNote}，${followup}。`;
    } else if (templateIdx === 2) {
      // 困难模板 C：换地点修正体 + 干扰细节
      requiredPlaceDistractors.push(cancelledPlace);
      passage = `临时提醒场地变动：原本约在${cancelledPlace}集合，现已改到${place}，千万别跑错。${time}由${person}带队与${companion}汇合，现场先${task.phrase}并清点${count.objectPhrase}。${hardNote}，${followup}。`;
    } else {
      // 困难模板 D：对话转述 + 双改期改地修正体
      requiredTimeDistractors.push(cancelledTime);
      requiredPlaceDistractors.push(cancelledPlace);
      passage = `刚才${companion}发语音转达最新变动：原本定在${cancelledTime}、${cancelledPlace}的安排已取消，最新改在${time}于${place}进行，由${person}统一带队。请务必提前备好${count.objectPhrase}，到场先${task.phrase}，${followup}。`;
    }
  }

  const paperId =
    audience === 'general'
      ? `variant-${level}-${normalizedSeed}`
      : `variant-${audience}-${level}-${normalizedSeed}`;

  const questions: Question[] = [
    {
      id: `${paperId}-q1`,
      prompt: '活动约定在什么时间？',
      answer: time,
      choices: buildChoices(time, wb.times, rand, requiredTimeDistractors),
      category: '时间',
    },
    {
      id: `${paperId}-q2`,
      prompt: level === 'easy' ? wb.personQuestionEasy : wb.personQuestionMulti,
      answer: person,
      choices: buildChoices(
        person,
        wb.people.filter((p) => p !== companion),
        rand,
      ),
      category: '人物',
    },
    {
      id: `${paperId}-q3`,
      prompt: '约定的地点在哪里？',
      answer: place,
      choices: buildChoices(place, wb.places, rand, requiredPlaceDistractors),
      category: '地点',
    },
    {
      id: `${paperId}-q4`,
      prompt: '到场后主要做什么任务？',
      answer: task.label,
      choices: buildChoices(
        task.label,
        wb.tasks.map((t) => t.label),
        rand,
      ),
      category: '任务',
    },
    {
      id: `${paperId}-q5`,
      prompt: wb.countQuestion,
      answer: count.answer,
      choices: buildChoices(
        count.answer,
        wb.counts.map((c) => c.answer),
        rand,
      ),
      category: '数字',
    },
  ];

  const withInterference = level !== 'easy';

  return {
    id: paperId,
    level,
    methods: level === 'hard' ? ['chunking', 'encoding', 'palace'] : ['chunking', 'association', 'story'],
    title: `随机变式 · ${scenarioTitle}`,
    passage,
    chunks: [
      { label: '时间', text: time },
      { label: '人物', text: level === 'easy' ? person : `${person}、${companion}` },
      { label: '地点', text: place },
      { label: '任务', text: task.label },
      { label: '数字', text: count.objectPhrase },
    ],
    withInterference,
    interference: withInterference ? buildVariantInterference(normalizedSeed, rand, audience) : undefined,
    questions,
  };
}

/** Deterministically reconstruct a variant paper from its id (for WrongBook & PracticeEnd). */
export function parseVariantPaperId(id: string): Paper | undefined {
  const m = VARIANT_ID_RE.exec(id);
  if (!m) return undefined;
  const audience = (m[1] as AudiencePack | undefined) ?? 'general';
  const level = m[2] as PaperLevel;
  const seed = Number(m[3]);
  return generateVariantPaper(level, seed, audience);
}

/** Resolve a variant question id back to its paper + question. */
export function findVariantQuestion(questionId: string): { paper: Paper; question: Question } | undefined {
  const m = VARIANT_QID_RE.exec(questionId);
  if (!m) return undefined;
  const paper = parseVariantPaperId(m[1]);
  const question = paper?.questions.find((q) => q.id === questionId);
  return paper && question ? { paper, question } : undefined;
}
