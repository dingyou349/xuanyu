use std::{path::PathBuf, process::Stdio, time::Duration};

use serde_json::{json, Value};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::Command,
};

use super::TEXT_LIMIT;

const PAGE_LIMIT: u32 = 500;
const REPLY_LIMIT: u64 = 6 + 256 + 3 * TEXT_LIMIT as u64;

pub(super) struct Extraction {
    pub text: String,
    pub metadata: Value,
    pub detected_mime: Option<String>,
}

pub(super) fn extract(bytes: &[u8], pdf: bool, detect_mime: bool) -> Result<Extraction, String> {
    let runtime = tokio::runtime::Handle::try_current().map_err(|error| error.to_string())?;
    runtime.block_on(async {
        tokio::time::timeout(Duration::from_secs(25), run(bytes, pdf, detect_mime))
            .await
            .map_err(|_| "资料解析超时".to_owned())?
    })
}

fn bundle() -> Result<PathBuf, String> {
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    let directory = executable.parent().ok_or("无法定位本地资料解析组件")?;
    // Cargo test executables live in the profile's deps subdirectory.
    #[cfg(test)]
    let directory = directory.parent().ok_or("无法定位本地资料解析组件")?;
    let root = directory.join("ai-material-runtime");
    if !root.join("material-extractor.jar").is_file() {
        return Err("本地资料解析组件未安装".into());
    }
    Ok(root)
}

async fn run(bytes: &[u8], pdf: bool, detect_mime: bool) -> Result<Extraction, String> {
    let root = bundle()?;
    let cp = std::env::join_paths([root.join("material-extractor.jar"), root.join("lib/*")])
        .map_err(|error| error.to_string())?;
    let mut command =
        Command::new(
            root.join("java/bin")
                .join(if cfg!(windows) { "java.exe" } else { "java" }),
        );
    command
        .current_dir(&root)
        .args([
            "-Xmx256m",
            "-XX:+UseSerialGC",
            "-XX:+ExitOnOutOfMemoryError",
            "-Djava.awt.headless=true",
            "-cp",
        ])
        .arg(cp)
        .args([
            "MaterialExtractor",
            if pdf { "pdf" } else { "doc" },
            if detect_mime { "true" } else { "false" },
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    for key in [
        "JAVA_TOOL_OPTIONS",
        "_JAVA_OPTIONS",
        "JDK_JAVA_OPTIONS",
        "CLASSPATH",
    ] {
        command.env_remove(key);
    }
    #[cfg(windows)]
    command.creation_flags(0x08000000); // CREATE_NO_WINDOW

    let mut child = command.spawn().map_err(|_| "无法启动本地资料解析组件")?;
    let mut stdin = child.stdin.take().expect("piped stdin");
    let mut stdout = child
        .stdout
        .take()
        .expect("piped stdout")
        .take(REPLY_LIMIT + 1);
    let mut reply = Vec::new();
    let (written, read) = tokio::join!(
        async move { stdin.write_all(bytes).await },
        stdout.read_to_end(&mut reply),
    );
    read.map_err(|_| "无法读取本地资料解析结果")?;
    if reply.len() as u64 > REPLY_LIMIT {
        return Err("本地资料解析结果超过上限".into());
    }
    let exit = child.wait().await.map_err(|_| "本地资料解析组件异常退出")?;
    if !exit.success() || written.is_err() {
        return Err("本地资料解析组件异常退出".into());
    }
    match reply.as_slice() {
        [1, message @ ..] => Err(String::from_utf8_lossy(message).into_owned()),
        [0, count0, count1, count2, count3, truncated @ (0 | 1), payload @ ..] => {
            let count = u32::from_be_bytes([*count0, *count1, *count2, *count3]);
            let mut metadata = if pdf {
                json!({"pageCount":count,"extractor":"pdfbox"})
            } else {
                json!({"paragraphCount":count,"extractor":"poi-hwpf"})
            };
            if pdf && count > PAGE_LIMIT {
                metadata["pagesTruncated"] = json!(true);
                metadata["pageCap"] = json!(PAGE_LIMIT);
            }
            if *truncated == 1 {
                metadata["truncated"] = json!(true);
                metadata["textCap"] = json!(TEXT_LIMIT);
            }
            let payload = std::str::from_utf8(payload).map_err(|_| "本地资料解析结果编码无效")?;
            let (mime, text) = payload.split_once('\n').ok_or("本地资料解析结果格式无效")?;
            Ok(Extraction {
                text: text.to_owned(),
                metadata,
                detected_mime: detect_mime.then(|| mime.to_owned()),
            })
        }
        _ => Err("本地资料解析结果格式无效".into()),
    }
}
