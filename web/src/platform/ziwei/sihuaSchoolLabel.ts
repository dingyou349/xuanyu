const labels: Readonly<Record<string, string>> = {
  beipai: '通用·飞星',
  zhongzhou: '中州派',
  quanshu: '全书系',
  beixiang: '北派(天相忌)',
  custom: '自定义',
};

export function zwSihuaSchoolLabel(school: string): string {
  return Object.hasOwn(labels, school) ? labels[school]! : labels.beipai!;
}
