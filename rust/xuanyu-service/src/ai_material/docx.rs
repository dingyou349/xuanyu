//! Extract the main WordprocessingML story from an in-memory OPC package.
//! Referenced stories that need POI-specific composition are rejected explicitly.
use quick_xml::{
    events::{BytesStart, Event},
    name::ResolveResult,
    reader::NsReader,
    XmlVersion,
};
use std::io::{Cursor, Read};
use zip::ZipArchive;

const WORD: &str = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const REL: &str = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPES: &str = "http://schemas.openxmlformats.org/package/2006/content-types";
const DOCUMENT_TYPE: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const OFFICE_REL: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
const MAX_ENTRIES: usize = 2_000;
const MAX_XML: u64 = 16 * 1024 * 1024;
const INVALID: &str =
    "No valid entries or contents found, this is not a valid OOXML (Office Open XML) file";
const UNSUPPORTED: &str = "当前本地服务尚未提供该 Word 文档结构的完整提取";
type Result<T> = std::result::Result<T, String>;
type Package<'a> = ZipArchive<Cursor<&'a [u8]>>;

fn read_part(archive: &mut Package<'_>, name: &str, limit: u64) -> Result<String> {
    let file = archive.by_name(name).map_err(|_| INVALID.to_owned())?;
    if file.encrypted()
        || file.size() > limit
        || (file.size() > 100 * 1024 && file.size() > file.compressed_size().saturating_mul(1000))
    {
        return Err("DOCX 文档部件超过安全读取限制".into());
    }
    let mut body = String::new();
    file.take(limit + 1)
        .read_to_string(&mut body)
        .map_err(|_| INVALID.to_owned())?;
    if body.len() as u64 > limit {
        return Err("DOCX 文档部件超过安全读取限制".into());
    }
    Ok(body)
}

fn attr(el: &BytesStart<'_>, name: &str) -> Result<Option<String>> {
    for attr in el.attributes() {
        let attr = attr.map_err(|_| INVALID.to_owned())?;
        if attr.key.as_ref() == name {
            return attr
                .normalized_value(XmlVersion::Implicit1_0)
                .map(|s| Some(s.into_owned()))
                .map_err(|_| INVALID.to_owned());
        }
    }
    Ok(None)
}

// An OPC document can use another internal part name. Never open filesystem paths,
// external relationships, DTDs, or resource URLs.
fn package_part(
    xml: &str,
    ns: &str,
    element: &str,
    mut inspect: impl FnMut(&BytesStart<'_>) -> Result<()>,
) -> Result<()> {
    let mut reader = NsReader::from_str(xml);
    let mut depth = 0usize;
    loop {
        let (space, event) = reader
            .read_resolved_event()
            .map_err(|_| INVALID.to_owned())?;
        match event {
            Event::Start(ref el) | Event::Empty(ref el) => {
                if depth == 1
                    && matches!(space,ResolveResult::Bound(s) if s.0==ns)
                    && el.local_name().as_ref() == element
                {
                    inspect(el)?;
                }
                if matches!(event, Event::Start(_)) {
                    depth += 1;
                }
                if depth > 32 {
                    return Err(INVALID.into());
                }
            }
            Event::End(_) => depth = depth.checked_sub(1).ok_or(INVALID)?,
            Event::DocType(_) => return Err(INVALID.into()),
            Event::Eof if depth == 0 => return Ok(()),
            Event::Eof => return Err(INVALID.into()),
            _ => {}
        }
    }
}

pub(super) fn extract(bytes: &[u8]) -> Result<(String, usize)> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).map_err(|_| INVALID.to_owned())?;
    if archive.len() > MAX_ENTRIES {
        return Err("DOCX 文档条目超过安全读取限制".into());
    }
    if archive.is_empty() {
        return Err(INVALID.into());
    }
    if archive.index_for_name("[Content_Types].xml").is_none() {
        return Err("org.apache.poi.openxml4j.exceptions.InvalidFormatException: Package should contain a content type part [M1.13]".into());
    }
    let types = read_part(&mut archive, "[Content_Types].xml", 1024 * 1024)?;
    let mut typed_rels = false;
    package_part(&types, TYPES, "Default", |el| {
        if attr(el, "Extension")?.as_deref() == Some("rels") && attr(el, "ContentType")?.is_some() {
            typed_rels = true;
        }
        Ok(())
    })?;
    if !typed_rels {
        package_part(&types, TYPES, "Override", |el| {
            if attr(el, "PartName")?.as_deref() == Some("/_rels/.rels")
                && attr(el, "ContentType")?.is_some()
            {
                typed_rels = true;
            }
            Ok(())
        })?;
    }
    if !typed_rels && archive.index_for_name("_rels/.rels").is_some() {
        return Err("org.apache.poi.openxml4j.exceptions.InvalidFormatException: The part /_rels/.rels does not have any content type ! Rule: Package require content types when retrieving a part from a package. [M.1.14]".into());
    }
    let relationships = read_part(&mut archive, "_rels/.rels", 1024 * 1024)?;
    let mut main = None;
    package_part(&relationships, REL, "Relationship", |el| {
        if attr(el, "Type")?.as_deref() != Some(OFFICE_REL) {
            return Ok(());
        }
        if main.is_some() || attr(el, "TargetMode")?.as_deref() == Some("External") {
            return Err(INVALID.into());
        }
        let target = attr(el, "Target")?.ok_or(INVALID)?;
        let name = target.strip_prefix('/').unwrap_or(&target);
        if name.contains(['\\', ':', '?', '#', '%'])
            || name.split('/').any(|s| matches!(s, "" | "." | ".."))
        {
            return Err(INVALID.into());
        }
        main = Some(name.to_owned());
        Ok(())
    })?;
    let main = main.ok_or(INVALID)?;
    let part = format!("/{main}");
    let mut declared = false;
    package_part(&types, TYPES, "Override", |el| {
        if attr(el, "PartName")?.as_deref() == Some(part.as_str()) {
            declared = attr(el, "ContentType")?.as_deref() == Some(DOCUMENT_TYPE);
        }
        Ok(())
    })?;
    if !declared {
        return Err(INVALID.into());
    }
    document(&read_part(&mut archive, &main, MAX_XML)?)
}

#[derive(Clone, Copy, PartialEq)]
enum Block {
    Document,
    Body,
    Table,
    Row(usize),
    Cell(usize),
    Paragraph,
    Run,
    Link,
    Text,
    Properties,
    Skip,
}

struct Story {
    stack: Vec<Block>,
    text: String,
    paragraphs: usize,
    saw_body: bool,
    saw_root: bool,
}
impl Story {
    fn open(&mut self, space: ResolveResult<'_>, el: &BytesStart<'_>) -> Result<()> {
        if self.stack.len() >= 128 {
            return Err("DOCX 文档层级过深".into());
        }
        let name = el.local_name();
        let name = name.as_ref();
        let word = matches!(space,ResolveResult::Bound(s) if s.0==WORD);
        let parent = self.stack.last_mut();
        let kind = if matches!(parent, Some(Block::Skip)) {
            Block::Skip
        } else if !word {
            return Err(UNSUPPORTED.into());
        } else if matches!(
            name,
            "caps"
                | "smallCaps"
                | "headerReference"
                | "footerReference"
                | "footnoteReference"
                | "endnoteReference"
                | "commentRangeStart"
                | "commentReference"
                | "ruby"
                | "drawing"
                | "object"
                | "sym"
                | "sdt"
                | "altChunk"
                | "del"
                | "ins"
                | "moveTo"
                | "moveFrom"
        ) {
            return Err(UNSUPPORTED.into());
        } else if matches!(parent, Some(Block::Properties)) {
            Block::Properties
        } else {
            match (name, parent) {
                ("document", None) if !self.saw_root => {
                    self.saw_root = true;
                    Block::Document
                }
                ("body", Some(Block::Document)) if !self.saw_body => {
                    self.saw_body = true;
                    Block::Body
                }
                ("p", Some(Block::Body)) => {
                    self.paragraphs += 1;
                    Block::Paragraph
                }
                ("tbl", Some(Block::Body)) => Block::Table,
                ("tr", Some(Block::Table)) => Block::Row(0),
                ("tc", Some(Block::Row(cells))) => {
                    if *cells > 0 {
                        self.text.push('\t');
                    }
                    *cells += 1;
                    Block::Cell(0)
                }
                ("p", Some(Block::Cell(paras))) => {
                    if *paras > 0 {
                        self.text.push('\t');
                    }
                    *paras += 1;
                    Block::Paragraph
                }
                ("hyperlink", Some(Block::Paragraph)) => Block::Link,
                ("r", Some(Block::Paragraph | Block::Link)) => Block::Run,
                ("t", Some(Block::Run)) => Block::Text,
                ("br" | "cr", Some(Block::Run)) => {
                    self.text.push('\n');
                    Block::Skip
                }
                ("tab" | "ptab", Some(Block::Run)) => {
                    self.text.push('\t');
                    Block::Skip
                }
                ("instrText" | "fldChar" | "lastRenderedPageBreak", Some(Block::Run)) => {
                    Block::Skip
                }
                (
                    "bookmarkStart" | "bookmarkEnd" | "proofErr",
                    Some(Block::Paragraph | Block::Body),
                ) => Block::Skip,
                ("sectPr" | "pPr" | "rPr" | "tcPr" | "tblPr" | "trPr" | "tblGrid", _) => {
                    Block::Properties
                }
                _ => return Err(UNSUPPORTED.into()),
            }
        };
        self.stack.push(kind);
        Ok(())
    }
    fn close(&mut self) -> Result<()> {
        let kind = self.stack.pop().ok_or(INVALID)?;
        if kind == Block::Table
            || matches!(kind, Block::Row(_))
            || (kind == Block::Paragraph && self.stack.last() == Some(&Block::Body))
        {
            self.text.push('\n');
        }
        Ok(())
    }
}

fn document(xml: &str) -> Result<(String, usize)> {
    let mut reader = NsReader::from_str(xml);
    let mut story = Story {
        stack: Vec::new(),
        text: String::new(),
        paragraphs: 0,
        saw_body: false,
        saw_root: false,
    };
    loop {
        let (space, event) = reader
            .read_resolved_event()
            .map_err(|_| INVALID.to_owned())?;
        let in_text = story.stack.last() == Some(&Block::Text);
        match event {
            Event::Start(el) => story.open(space, &el)?,
            Event::Empty(el) => {
                story.open(space, &el)?;
                story.close()?;
            }
            Event::End(_) => story.close()?,
            Event::Text(text) if in_text => story
                .text
                .push_str(&text.xml_content(XmlVersion::Implicit1_0)),
            Event::CData(text) if in_text => story
                .text
                .push_str(&text.xml_content(XmlVersion::Implicit1_0)),
            Event::GeneralRef(entity) if in_text => {
                if let Some(c) = entity.resolve_char_ref().map_err(|_| INVALID.to_owned())? {
                    story.text.push(c);
                } else {
                    let c = match &*entity {
                        "lt" => '<',
                        "gt" => '>',
                        "amp" => '&',
                        "apos" => '\'',
                        "quot" => '"',
                        _ => return Err(INVALID.into()),
                    };
                    story.text.push(c);
                }
            }
            Event::DocType(_) => return Err(INVALID.into()),
            Event::Eof if story.stack.is_empty() && story.saw_body => {
                return Ok((story.text, story.paragraphs))
            }
            Event::Eof => return Err(INVALID.into()),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ai_material_docx_checked_xml_hierarchy_and_entities() {
        let xml = format!(
            r#"<q:document xmlns:q="{WORD}"><q:body><q:p><q:r><q:t>A&amp;&#x4E59;</q:t><q:br/><q:t>B</q:t></q:r></q:p></q:body></q:document>"#
        );
        assert_eq!(document(&xml).unwrap(), ("A&乙\nB\n".into(), 1));
        assert!(document(&xml.replace("<q:br/>", "<q:commentReference/>")).is_err());
        assert!(document(&xml.replace(WORD, "urn:unrelated")).is_err());
        assert!(document(&xml.replace("</q:body>", "")).is_err());
    }
    #[test]
    fn ai_material_docx_rejects_untrusted_packages() {
        assert!(extract(b"PK truncated").is_err());
        assert!(document("<!DOCTYPE x><a/>").is_err());
    }
}
