// @ts-nocheck
/**
 * 离线引擎"严禁造假"守卫。
 *
 * 只有真正移植了原版算法的引擎（八字 / 紫微 / 奇门 JS 源移植）才允许在离线环境返回结果。
 * 任何以近似公式、硬编码常量或测试夹具冒充计算结果的路径，一律 fail-closed 抛出本错误，
 * 不允许把"算不出来"伪装成"算出来了"。
 */

export class OfflineTechniqueUnavailableError extends Error {
  constructor(readonly kind: string, readonly detail?: string) {
    super(
      `离线模式暂不支持「${kind}」` +
        `${detail ? `：${detail}` : ""}；` +
        `请在联网环境使用该技法。`
    );
    this.name = "OfflineTechniqueUnavailableError";
  }
}

export function offlineTechniqueUnavailable(kind: string, detail?: string): never {
  throw new OfflineTechniqueUnavailableError(kind, detail);
}
