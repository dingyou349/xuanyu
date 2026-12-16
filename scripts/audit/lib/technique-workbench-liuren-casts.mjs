const methods = [
  ['bake2', '十二客·月建加太岁'], ['bake3', '十二客·太岁加月建'], ['bake4', '十二客·月建加日干'],
  ['bake5', '十二客·岁干加正时'], ['bake6', '十二客·月将加日干'], ['bake7', '十二客·月将加太岁'],
  ['bake8', '十二客·太岁加月将'], ['bake9', '十二客·月将加本命'], ['bake10', '十二客·月将加行年'],
  ['bake11', '十二客·太岁加本命'], ['bake12', '十二客·太岁加行年'],
  ['tsjs', '太岁加时'], ['yjjs', '月建加时'], ['xnjs', '行年加时'], ['bmjs', '本命加时'],
  ['cike1', '次客·一筹'], ['cike2', '次客·二筹'], ['cike3', '次客·三筹'],
  ['alnr', '年日对齐·陈旧事'], ['alns', '年时对齐·深远事'], ['alyr', '月日对齐·催迫事'], ['alys', '月时对齐·灵活事'],
  ['xuanshi', '选时·事发之时'], ['yanshu', '演数·随感之数（加时）'],
  ['baoshu', '报数/端法·活时（÷12定支）', '报数 / 端法·活时'], ['zheng', '正时正将'],
];

const reopened = new Set(['bake10', 'cike2', 'xuanshi', 'baoshu', 'zheng']);
export const liurenCastCases = methods.map(([value, label, originalLabel = label], index) => ({
  id: `workbench/liureng/castMethod/${value}`, value, label, originalLabel, before: methods.at(index - 1)[0],
  beforeLabel: methods.at(index - 1)[1],
  ...(value === 'xuanshi' && { branch: '酉' }),
  ...(value === 'yanshu' && { number: '7' }),
  ...(value === 'baoshu' && { number: '13' }),
  reopen: reopened.has(value),
}));
