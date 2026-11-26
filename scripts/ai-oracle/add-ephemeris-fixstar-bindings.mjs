/** ephemeris.rs 纯加法：swe_fixstar(TT) / swe_fixstar_mag 绑定 + NONUT 常量 + 两个方法。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../web/src-tauri/src/ephemeris.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 常量（Swiss SEFLG_NONUT = 64；文件内以 SWIEPH/SPEED 风格命名）
if (!t.includes('pub const NONUT')) {
  const anchor = 'pub const TOPOCENTRIC: i32 = 32768;';
  if (!t.includes(anchor)) {
    console.error('[miss] const anchor');
    process.exit(1);
  }
  t = t.replace(anchor, `${anchor}\n/// Swiss \`SEFLG_NONUT\`（不经章动；源码头文件值 64）。\npub const NONUT: i32 = 64;`);
}

// 2) extern 声明
if (!t.includes('fn swe_fixstar(')) {
  const anchor = `    fn swe_fixstar_ut(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;`;
  if (!t.includes(anchor)) {
    console.error('[miss] extern anchor');
    process.exit(1);
  }
  t = t.replace(
    anchor,
    anchor +
      `

    /// Swiss \`swe_fixstar\`: TT-epoch variant (same signature as the UT one).
    fn swe_fixstar(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    /// Swiss \`swe_fixstar_mag\`: star magnitude from the bundled source table.
    fn swe_fixstar_mag(
        star: *mut c_char,
        mag: *mut c_double,
        error: *mut c_char,
    ) -> c_int;`,
  );
}

// 3) impl 方法（插在 fixed_star 方法之后、house_position 注释之前）
if (!t.includes('pub fn fixed_star_tt')) {
  const anchor = `    /// Continuous Swiss native mundane house position, 1..13, without a`;
  if (!t.includes(anchor)) {
    console.error('[miss] impl anchor');
    process.exit(1);
  }
  const methods = `    /// TT-epoch fixed star (\`swe_fixstar\`)，与 \`swe_fixstar_ut\` 同签名。
    /// 纯新增：\`fixed_star()\` 的既有 UT 行为与签名保持不变。
    pub fn fixed_star_tt(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        let input = CString::new(star).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut name = [0 as c_char; 256];
        for (i, byte) in input.as_bytes().iter().enumerate() {
            if i >= name.len() - 1 {
                return Err("Fixed star name too long".into());
            }
            name[i] = *byte as c_char;
        }
        let mut result = [0.0; 6];
        let mut error = [0 as c_char; 256];
        let code = unsafe {
            swe_fixstar(name.as_mut_ptr(), jd, flags, result.as_mut_ptr(), error.as_mut_ptr())
        };
        if code < 0 || result.iter().any(|v| !v.is_finite()) {
            let reason = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss fixed star (TT) {star}: {reason}"));
        }
        Ok(result)
    }

    /// Swiss \`swe_fixstar_mag\`：返回 \`(星等, Swiss 解析名)\`（源表口径，非倒推）。
    pub fn fixstar_mag(&self, star: &str) -> Result<(f64, String), String> {
        let input = CString::new(star).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut name = [0 as c_char; 256];
        for (i, byte) in input.as_bytes().iter().enumerate() {
            if i >= name.len() - 1 {
                return Err("Fixed star name too long".into());
            }
            name[i] = *byte as c_char;
        }
        let mut mag = 0.0 as c_double;
        let mut error = [0 as c_char; 256];
        let code = unsafe { swe_fixstar_mag(name.as_mut_ptr(), &mut mag, error.as_mut_ptr()) };
        if code < 0 || !mag.is_finite() {
            let reason = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss fixstar_mag {star}: {reason}"));
        }
        let resolved = unsafe { CStr::from_ptr(name.as_ptr()) }.to_string_lossy().to_string();
        Ok((mag, resolved))
    }

${anchor}`;
  t = t.replace(anchor, methods);
}

writeFileSync(p, t);
console.log('[ok] ephemeris.rs additions');
