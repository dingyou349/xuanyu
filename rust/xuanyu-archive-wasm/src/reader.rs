//! 列式二进制 `.xybin` v1 读取游标（零拷贝切片 + 边界校验）

pub const MAGIC: &[u8; 4] = b"XYB1";
pub const I32_NULL: i32 = i32::MIN;
pub const U16_NULL: u16 = u16::MAX;

pub struct BinReader<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> BinReader<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, pos: 0 }
    }

    pub fn read_bytes(&mut self, len: usize) -> Result<&'a [u8], String> {
        let end = self.pos.checked_add(len).ok_or_else(|| "offset overflow".to_string())?;
        if end > self.bytes.len() {
            return Err(format!("unexpected EOF: need {} bytes at {}", len, self.pos));
        }
        let slice = &self.bytes[self.pos..end];
        self.pos = end;
        Ok(slice)
    }

    pub fn read_magic(&mut self) -> Result<(), String> {
        let m = self.read_bytes(4)?;
        if m != MAGIC {
            return Err("invalid XYB1 magic".to_string());
        }
        Ok(())
    }

    pub fn read_u32(&mut self) -> Result<u32, String> {
        let b = self.read_bytes(4)?;
        Ok(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }

    pub fn read_u8_vec(&mut self, count: usize) -> Result<Vec<u8>, String> {
        Ok(self.read_bytes(count)?.to_vec())
    }

    pub fn read_u16_vec(&mut self, count: usize) -> Result<Vec<u16>, String> {
        let b = self.read_bytes(count * 2)?;
        let mut out = Vec::with_capacity(count);
        for chunk in b.chunks_exact(2) {
            out.push(u16::from_le_bytes([chunk[0], chunk[1]]));
        }
        Ok(out)
    }

    pub fn read_u32_vec(&mut self, count: usize) -> Result<Vec<u32>, String> {
        let b = self.read_bytes(count * 4)?;
        let mut out = Vec::with_capacity(count);
        for chunk in b.chunks_exact(4) {
            out.push(u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
        }
        Ok(out)
    }

    pub fn read_i32_vec(&mut self, count: usize) -> Result<Vec<i32>, String> {
        let b = self.read_bytes(count * 4)?;
        let mut out = Vec::with_capacity(count);
        for chunk in b.chunks_exact(4) {
            out.push(i32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
        }
        Ok(out)
    }

    pub fn read_string_dict(&mut self) -> Result<Vec<String>, String> {
        let count = self.read_u32()? as usize;
        let mut out = Vec::with_capacity(count);
        for _ in 0..count {
            let len = self.read_u32()? as usize;
            let bytes = self.read_bytes(len)?;
            let s = std::str::from_utf8(bytes)
                .map_err(|e| format!("invalid utf8 in dict: {e}"))?
                .to_string();
            out.push(s);
        }
        Ok(out)
    }

    pub fn read_string_column(&mut self, count: usize) -> Result<StringColumn, String> {
        let offsets = self.read_u32_vec(count + 1)?;
        let blob_len = self.read_u32()? as usize;
        let blob = self.read_bytes(blob_len)?.to_vec();
        Ok(StringColumn { offsets, blob })
    }

    pub fn read_paired_column(&mut self, count: usize) -> Result<PairedStringColumn, String> {
        let a_offsets = self.read_u32_vec(count)?;
        let a_lens = self.read_u32_vec(count)?;
        let b_offsets = self.read_u32_vec(count)?;
        let b_lens = self.read_u32_vec(count)?;
        let blob_len = self.read_u32()? as usize;
        let blob = self.read_bytes(blob_len)?.to_vec();
        Ok(PairedStringColumn {
            a_offsets,
            a_lens,
            b_offsets,
            b_lens,
            blob,
        })
    }
}

pub struct StringColumn {
    offsets: Vec<u32>,
    blob: Vec<u8>,
}

impl StringColumn {
    #[inline]
    pub fn get(&self, idx: usize) -> &str {
        let start = self.offsets[idx] as usize;
        let end = self.offsets[idx + 1] as usize;
        std::str::from_utf8(&self.blob[start..end]).unwrap_or("")
    }
}

pub struct PairedStringColumn {
    a_offsets: Vec<u32>,
    a_lens: Vec<u32>,
    b_offsets: Vec<u32>,
    b_lens: Vec<u32>,
    blob: Vec<u8>,
}

impl PairedStringColumn {
    #[inline]
    pub fn get_a(&self, idx: usize) -> &str {
        let start = self.a_offsets[idx] as usize;
        let len = self.a_lens[idx] as usize;
        std::str::from_utf8(&self.blob[start..start + len]).unwrap_or("")
    }

    #[inline]
    pub fn get_a_prefix(&self, idx: usize, max_bytes: usize) -> &str {
        let start = self.a_offsets[idx] as usize;
        let len = (self.a_lens[idx] as usize).min(max_bytes);
        std::str::from_utf8(&self.blob[start..start + len]).unwrap_or("")
    }

    #[inline]
    pub fn get_b(&self, idx: usize) -> &str {
        let start = self.b_offsets[idx] as usize;
        let len = self.b_lens[idx] as usize;
        std::str::from_utf8(&self.blob[start..start + len]).unwrap_or("")
    }
}

#[inline]
pub fn matches_any(haystack: &str, queries: &[String]) -> bool {
    if queries.is_empty() {
        return true;
    }
    for q in queries {
        if !q.is_empty() && haystack.contains(q.as_str()) {
            return true;
        }
    }
    false
}
