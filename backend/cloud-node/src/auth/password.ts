import bcrypt from "bcryptjs";

/**
 * 密码哈希（B8-3a，设计文档 §5.4）。
 *
 * 真值来自 backend/src/main/java/com/horosa/mobile/AccountService.java:17（new BCryptPasswordEncoder(12)）
 * 与 Input.java:32-36（注册侧 8..72 码点 + ≤72 字节）。JVM 探针实测（JDK 21 + spring-security-crypto 6.5.5）：
 *   - Java joins bcryptjs：$2b$12$ 前缀的哈希能被 BCryptPasswordEncoder.matches 校验通过（true）；
 *   - Java matches(73 字节密码, 72 字节哈希) === true（BCrypt 内部静默截断，不抛错）；
 *   - Java encode(73 字节) 抛 IllegalArgumentException("password cannot be more than 72 bytes")；
 *   - bcryptjs compare(73 字节, 72 字节哈希) === true —— 与 Java matches 的截断行为一致
 *     （设计文档 §5.4 称"bcryptjs 不会自动截断"，实测有出入，按实测写文档）。
 *
 * 因此登录侧必须像 AccountService.java:99-101 一样先做字节数守卫，不能只依赖 compare。
 */

/** AccountService.java:17 —— cost 12 */
export const BCRYPT_COST = 12;
/** Input.java:34 / AccountService.java:100 —— bcrypt 的有效输入上限是 72 字节 */
export const MAX_PASSWORD_BYTES = 72;

/** AccountService.java:20 —— 用户不存在时也要跑一次 compare，保持耗时特征 */
export const DUMMY_PASSWORD = "dummy-password-unmatchable";
/** bcryptjs 3.x 生成的 $2b$12$ 哈希（cost 12；实测 compare(DUMMY_PASSWORD, 本常量) === true） */
export const DUMMY_PASSWORD_HASH = "$2b$12$LyIuIQrOvdhcAhyBfHykUuGOQ5YXQxAT1Q1Rld9NFq7VHkj.UoDJO";

/** Input.java:34 / AccountService.java:100 —— 按 UTF-8 字节数计，而不是 UTF-16 长度。 */
export function passwordByteLength(password: string): number {
  return Buffer.byteLength(password, "utf8");
}

/**
 * 写侧：新注册用 cost 12（设计文档 §5.4），产出 $2b$ 前缀，Spring 的 BCryptPasswordEncoder 能校验。
 * 超过 72 字节直接抛错（等价 Java encode 的 IllegalArgumentException）；调用方必须先做 Input.password 校验。
 */
export async function hashPassword(password: string, cost: number = BCRYPT_COST): Promise<string> {
  if (passwordByteLength(password) > MAX_PASSWORD_BYTES) {
    throw new RangeError("bcrypt 只接受 ≤72 字节的密码（Input.java:34）");
  }
  return bcrypt.hash(password, cost);
}

/**
 * 读侧：AccountService.java:99-101 的复刻 —— 先判 ≤72 字节，再 compare。
 * 超长返回 false（等价 Java 的 p.getBytes().length <= 72 && bcrypt.matches(...) 短路）。
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (passwordByteLength(password) > MAX_PASSWORD_BYTES) return false;
  return bcrypt.compare(password, hash);
}

/** Accounts without a local credential still use the dummy comparison. */
export async function verifyAccountPassword(password: string, hash: unknown, compare = verifyPassword, dummy = DUMMY_PASSWORD_HASH): Promise<boolean> {
  if (passwordByteLength(password) > MAX_PASSWORD_BYTES) return false;
  const storedHash = typeof hash === "string" ? hash : null;
  const matches = await compare(password, storedHash ?? dummy);
  return storedHash !== null && matches;
}
