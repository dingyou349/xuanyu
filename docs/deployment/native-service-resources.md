# Native service resources

Build the service from the main workspace. To make a standalone delivery, choose
a new output directory and run the following commands with local paths for
OpenJDK and the verified StarQue `BOOT-INF/lib`:

```powershell
python scripts/build-ai-material-runtime.py --jdk $openJdkHome --jar-dir $verifiedBootInfLib --profile release
python scripts/package-rust-service.py --profile release --output target/service-package
```

This command packages the existing binary; it does not build, restart a service,
copy user `.data`, replace an existing package or remove anything. It verifies
the XuanShi source manifest and copies the unchanged SQLite bundles, Swiss
ephemeris, OpenCC Apache-2.0 license, BSC5 MIT license and source notices. Restore
Git LFS objects first. A package manifest records all output file hashes.

In a deployment environment, set these absolute paths relative to the extracted
package, and set the user storage directory separately:

```powershell
$env:XUANYU_XUANSHI_DATA_DIR = Join-Path $packageDirectory 'resources/xuanshi'
$env:XUANYU_EPHE_PATH = Join-Path $packageDirectory 'resources/ephe'
$env:XUANYU_DATA_DIR = 'an-existing-or-new-private-user-data-directory'
```

`XUANYU_XUANSHI_DATA_DIR` accepts complete, checkpointed, immutable resource
snapshots. Missing/corrupt databases and nonempty WAL files return errors. Do not
point it at an actively written database. The service remains a local API with
the access and deployment boundaries described in the architecture guide.

The standard workspace startup script supplies the repository resource path.
Tauri packages carry the immutable datasets and their notices. Android materializes its
embedded data in an application-private, content-versioned asset directory.
Desktop tests of that installer logic do not establish Android device support.

## Local PDF and legacy Word extraction

The loopback-only `/aianalysis/materials/extract` route uses a headless document
runtime for PDF and legacy `.doc` uploads. Prepare the runtime on the target
platform with a redistributable OpenJDK 17 or newer and the pinned libraries
from the verified StarQue Windows installation's `BOOT-INF/lib` directory.
The build checks the library hashes and uses the local files directly.

For a workspace debug build, use `--profile debug`. The service finds
`ai-material-runtime/` next to its executable and loads it only on an authorized
PDF or DOC request. Keep the directory and its license notices with the binary
when redistributing a package that supports those formats. The endpoint streams
document bytes to the tool over stdin and reads the result from stdout. Plain
text and DOCX use native extraction in the Rust service.

With the debug runtime prepared, run the local extraction tests with
`cargo test -p xuanyu-service --lib ai_material -- --include-ignored --test-threads=1`.
