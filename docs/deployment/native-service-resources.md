# Native service resources

Build the service from the main workspace. To make a standalone delivery, choose
a new output directory and run:

```powershell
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
$env:HOROSA_XUANSHI_DATA_DIR = Join-Path $packageDirectory 'resources/xuanshi'
$env:HOROSA_EPHE_PATH = Join-Path $packageDirectory 'resources/ephe'
$env:HOROSA_DATA_DIR = 'an-existing-or-new-private-user-data-directory'
```

`HOROSA_XUANSHI_DATA_DIR` accepts complete, checkpointed, immutable resource
snapshots. Missing/corrupt databases and nonempty WAL files return errors. Do not
point it at an actively written database. The service remains a local API with
the access and deployment boundaries described in the architecture guide.

The standard workspace startup script supplies the repository resource path.
Tauri packages carry the same resources and notices; Android materializes its
embedded data in an application-private, content-versioned asset directory.
Desktop tests of that installer logic do not establish Android device support.
