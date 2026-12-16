import { asRecord } from './qizhengRecordHelpers';

// 神煞与星曜释义字典
const GUOLAO_STAR_NOTES: Record<string, string> = {
  红鸾: '临限, 主婚喜',
  天喜: '临限, 主婚喜',
  禄勋: '主福禄, 入垣庙则位崇',
  文昌: '主聪明、智慧、文学, 入庙则贵',
  天厨: '主食禄',
  唐符: '主职权',
  国印: '主显爵、权印',
  阳刃: '主分离、横祸, 昼生忌阳刃',
  阴刃: '主分离、横祸, 夜生忌阴刃',
  飞刃: '主分离、凶刃, 夜生忌',
  天耗: '主失财, 忌入财帛宫',
  地耗: '主失财, 忌入财帛宫',
  月符: '主官非、口舌, 忌临身命限',
  月廉: '主不吉, 忌临身命',
  注受: '主化凶为吉, 身命逢之定富贵',
  月杀: '主误杀, 忌临命限',
  地丧: '主丧服、破财, 入夫妻宫, 主难为妻',
  天雄: '主破财、官事、疾病',
  地雌: '主丧服、破财, 忌入官禄宫',
  白虎: '主破财、官事、疾病',
  飞廉: '主横事、恶死, 忌临命限度',
  太岁: '主不测之灾, 忌临命限',
  剑锋: '身命值之, 更加年限值之, 主恶死',
  伏尸: '主脓血、落胎',
  太阳: '主男泰女否',
  太阴: '主女泰男否',
  天空: '主不利财、刑子, 忌临命限',
  勾神: '主官灾、徙流, 答杖',
  贯索: '主官灾、徙流, 答杖',
  五鬼: '主诉讼, 忌临命限',
  死符: '主争讼、灾病, 忌临命限',
  小耗: '主不利财, 散财',
  月德: '主逢凶化吉',
  大耗: '主不利财, 散财',
  阑干: '主伤残、自隘, 忌临命限',
  天厄: '主争讼、灾病、不测之灾',
  卷舌: '主官非、横事、有子不育',
  绞杀: '主官非、横事、丧事, 忌临限',
  天狗: '主血光、刑旭, 忌临流年命限',
  病符: '主争讼、灾病, 忌临命限',
  蓦越: '主争讼、灾病, 忌临命限',
  的杀: '主官非、破财, 忌临命宫',
  咸池: '主桃花、浪漫、风流',
  桃花: '主桃花、浪漫、风流',
  血刃: '男主血光灾, 女主疾厄患',
  浮沉: '主水厄, 临命限, 忌行船',
  解神: '主解凶化吉, 临命限, 能解一切凶神化吉',
  孤辰: '主刑害、损六亲, 男克妻孤独, 忌临身命、夫妻、男女宫',
  寡宿: '主刑害、损六亲, 女克夫寡居, 忌临身命、夫妻、男女宫',
  三刑: '主官灾、悲伤、不测, 忌临身命限、夫妻宫',
  六害: '主官灾、悲伤、不测, 忌临身命限、夫妻宫',
  劫杀: '主招贼、失脱, 忌外出',
  亡神: '主招贼、失脱, 忌外出',
  华盖: '主孤独、才艺, 逢空亡, 为方外之人',
  天哭: '主孝服、家宅不宁',
  天德: '主一生吉利',
  紫微: '主逢凶化吉, 吉上加吉',
  驿马: '主变动迁异, 板鞍同到命限, 少年腾达',
  黄幡: '主缠绵有病、损六畜、破财',
  豹尾: '主缠绵有病、损六畜、破财',
  地解: '主解凶化吉, 临命限, 能解一切凶神化吉',
  披头: '主丧事, 幼失双亲, 家事不宁',
  大杀: '主横事、恶死, 忌临命限度',
  玉贵: '主清贵荣显, 文翰之贵',
  天贵: '昼生主聪明智慧、逢凶化吉',
};

const GUOLAO_SHENSHA_DOC: Record<string, { jx: string; desc: string }> = {
  禄勋: { jx: '吉', desc: '主爵禄俸禄、进财得位，居命主食禄丰足。' },
  文昌: { jx: '吉', desc: '主文章科甲、聪明智巧，利读书功名。' },
  天厨: { jx: '吉', desc: '主食禄丰盈、衣食不缺。' },
  天德: { jx: '吉', desc: '主逢凶化吉、阴德庇佑，百事吉利。' },
  天喜: { jx: '吉', desc: '主喜庆婚姻、添丁进口之事。' },
  红鸾: { jx: '吉', desc: '主婚姻喜事、男婚女嫁。' },
  天贵: { jx: '吉', desc: '天乙贵人，主贵人扶助、逢难有救。' },
  玉贵: { jx: '吉', desc: '玉堂贵人，主清贵荣显、文翰之贵。' },
  国印: { jx: '吉', desc: '主掌印权柄、官印之喜。' },
  解神: { jx: '吉', desc: '主解厄消灾、逢凶能解。' },
  地解: { jx: '吉', desc: '主解厄于下、消弭灾咎。' },
  紫微: { jx: '吉', desc: '帝座尊星，主尊贵制煞、逢凶呈祥。' },
  卦气: { jx: '吉', desc: '主生机时令得位、谋望顺遂。' },
  唐符: { jx: '中', desc: '岁前神煞，主官事文符之应，吉凶视所会。' },
  岁驾: { jx: '中', desc: '太岁所临，主一岁祸福之枢，宜静不宜犯。' },
  斗杓: { jx: '中', desc: '北斗杓柄所指，主岁时方位、动用所向。' },
  华盖: { jx: '中', desc: '主孤高艺术、聪明出世，临身多带孤寡。' },
  驿马: { jx: '中', desc: '主迁动出行、奔波变迁，吉则升迁、凶则奔劳。' },
  蓦越: { jx: '中', desc: '主越次超迁或意外变动。' },
  注受: { jx: '中', desc: '主承注禄命、受纳之应。' },
  游奕: { jx: '中', desc: '主游移巡行、往来不定。' },
  岁殿: { jx: '中', desc: '岁神所殿，主一岁所主之位。' },
  擎天: { jx: '中', desc: '主擎柱承力、担当之应。' },
  阑干: { jx: '中', desc: '主阻隔栏阻、进退迟滞。' },
  浮沉: { jx: '中', desc: '主升沉不定、起伏无常。' },
  天雄: { jx: '中', desc: '与地雌相对，主阳刚之气。' },
  地雌: { jx: '中', desc: '与天雄相对，主阴柔晦滞。' },
  劫杀: { jx: '凶', desc: '主劫夺破耗、意外伤灾。' },
  灾煞: { jx: '凶', desc: '主疾病灾厄、横逆之事。' },
  的杀: { jx: '凶', desc: '箭的所指，主伤灾刑克。' },
  大杀: { jx: '凶', desc: '主重大伤灾、凶险之应。' },
  月杀: { jx: '凶', desc: '主月内血光小灾。' },
  咸池: { jx: '凶', desc: '桃花煞，主色欲酒色、淫佚之事。' },
  伏尸: { jx: '凶', desc: '主旧疾沉疴、伏藏之灾。' },
  三刑: { jx: '凶', desc: '主刑伤刑罚、争讼牵连。' },
  勾神: { jx: '凶', desc: '勾绞之煞，主勾连牵绊、是非纠缠。' },
  黄幡: { jx: '凶', desc: '丧吊之煞，主孤寡招摇、丧吊之事。' },
  豹尾: { jx: '凶', desc: '与黄幡相对，丧煞随尾，主招凶带孝。' },
  孤辰: { jx: '凶', desc: '主孤独、刑克六亲。' },
  寡宿: { jx: '凶', desc: '主孤寡、刑克配偶。' },
  剑锋: { jx: '凶', desc: '主金刃血光之伤。' },
  飞廉: { jx: '凶', desc: '主口舌是非、飞灾横祸。' },
  病符: { jx: '凶', desc: '主疾病灾恙、旧病复发。' },
  六害: { jx: '凶', desc: '主六亲相害、暗中损耗。' },
  孤虚: { jx: '凶', desc: '主空亡孤虚、徒劳无功。' },
  年符: { jx: '凶', desc: '主一年官符是非。' },
  死符: { jx: '凶', desc: '主死丧疾厄、暗昧之灾。' },
  卷舌: { jx: '凶', desc: '主口舌官非、谗言争竞。' },
  绞杀: { jx: '凶', desc: '主缢绞血光之厄。' },
  亡神: { jx: '凶', desc: '主耗失败亡、精神恍惚。' },
  空亡: { jx: '凶', desc: '主虚耗落空、有名无实。' },
  天空: { jx: '凶', desc: '主虚空耗散、谋事落空。' },
  天厄: { jx: '凶', desc: '主厄难险阻、困顿之应。' },
  月廉: { jx: '凶', desc: '主月内廉察小煞、暗损。' },
  月符: { jx: '凶', desc: '主月内官符是非。' },
  天哭: { jx: '凶', desc: '主悲泣哭丧、忧戚之事。' },
  天狗: { jx: '凶', desc: '主伤灾血光、产育之忌。' },
  地耗: { jx: '凶', desc: '主田土耗损、家财消散。' },
  披头: { jx: '凶', desc: '主披麻孝服、丧事之应。' },
  飞刃: { jx: '凶', desc: '主飞来金刃之伤。' },
  阳刃: { jx: '凶', desc: '羊刃，主刚暴血刃、性烈招灾。' },
  血刃: { jx: '凶', desc: '主血光刀伤、产厄。' },
  贯索: { jx: '凶', desc: '主牢狱缧绁、官非系缚。' },
  五鬼: { jx: '凶', desc: '主鬼祟暗害、虚惊怪异。' },
  大耗: { jx: '凶', desc: '主大破财、耗散资财。' },
  小耗: { jx: '凶', desc: '主小破财、零星耗损。' },
};

const JX_TAG: Record<string, string> = { 吉: '【吉】', 凶: '【凶】', 中: '【中】' };
const SHENSHA_LIST_KEYS = ['list', 'names', 'gods', 'items', 'values', 'shensha'];
const GOD_NAME_ALIASES: Record<string, string> = {
  天乙贵人: '天贵',
  玉堂贵人: '玉贵',
};

export function guolaoShenShaTip(name: string): string {
  const key = `${name || ''}`.trim();
  if (!key) return '';
  const doc = GUOLAO_SHENSHA_DOC[key];
  if (doc) {
    return `${JX_TAG[doc.jx] || ''}${key}：${doc.desc}`;
  }
  if (GUOLAO_STAR_NOTES[key]) {
    return `${key}：${GUOLAO_STAR_NOTES[key]}`;
  }
  return `${key}：神煞（果老星宗专列）`;
}

function normalizeGodName(value: unknown): string {
  let name = `${value ?? ''}`.replace(/\s+/g, '');
  if (!name) return '';
  name = name.split(/[/／]/)[0];
  return GOD_NAME_ALIASES[name] || name;
}

// 真实神煞名称解析：支持 ["禄勋",...] / {list|names|gods|items|values:[...]} / {branchMap:{子:[...]}}
function shenshaNamesFrom(src: unknown): string[] {
  const out: string[] = [];
  const push = (v: unknown) => {
    const rec = asRecord(v);
    const n = rec ? rec.name ?? rec.god ?? rec.label ?? rec.key : v;
    const s = `${n ?? ''}`.trim();
    if (s && out.indexOf(s) < 0) out.push(s);
  };
  const collect = (v: unknown) => {
    if (!v) return;
    if (Array.isArray(v)) {
      v.forEach(push);
      return;
    }
    const rec = asRecord(v);
    if (rec) {
      const branchMap = asRecord(rec.branchMap) ?? asRecord(rec.byBranch);
      if (branchMap) {
        Object.keys(branchMap).forEach((k) => collect(branchMap[k]));
      }
      SHENSHA_LIST_KEYS.forEach((k) => collect(rec[k]));
    }
  };
  collect(src);
  return out;
}

export function resolveShenshaNames(...candidates: unknown[]): string[] {
  for (const c of candidates) {
    const got = shenshaNamesFrom(c);
    if (got.length) return got;
  }
  return [];
}

function branchGodsFromZiGods(src: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const rec = asRecord(src);
  const guolaoGods = asRecord(rec?.guolaoGods);
  const bazi = asRecord(rec?.bazi);
  const baziGods = asRecord(bazi?.guolaoGods);
  const nongli = asRecord(rec?.nongli);
  const nongliBazi = asRecord(nongli?.bazi);
  const nongliGods = asRecord(nongliBazi?.guolaoGods);
  const ziGods = asRecord(rec?.ziGods)
    ?? asRecord(guolaoGods?.ziGods)
    ?? asRecord(baziGods?.ziGods)
    ?? asRecord(nongliGods?.ziGods);
  if (!ziGods) return out;
  Object.keys(ziGods).forEach((zi) => {
    const one = asRecord(ziGods[zi]) ?? {};
    const names: string[] = [];
    ['goodGods', 'neutralGods', 'badGods', 'taisuiGods'].forEach((key) => {
      const list = Array.isArray(one[key]) ? one[key] : [];
      list.forEach((raw) => {
        const name = normalizeGodName(raw);
        if (name && names.indexOf(name) < 0) names.push(name);
      });
    });
    if (names.length) out[zi] = names;
  });
  return out;
}

function branchShenshaFrom(src: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const rec = asRecord(src);
  if (!rec) return out;
  const map = asRecord(rec.branchMap) ?? asRecord(rec.byBranch);
  if (map) {
    Object.keys(map).forEach((k) => {
      const names = shenshaNamesFrom(map[k]);
      if (names.length) out[k] = names;
    });
    if (Object.keys(out).length) return out;
  }
  return branchGodsFromZiGods(rec);
}

export function resolveBranchShensha(...candidates: unknown[]): Record<string, string[]> {
  for (const c of candidates) {
    const got = branchShenshaFrom(c);
    if (Object.keys(got).length) return got;
  }
  return {};
}
