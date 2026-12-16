"""Build the local headless document runtime beside a Cargo profile's executable."""

import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "rust/xuanyu-service/src/ai_material/MaterialExtractor.java"
# Redistribution inputs match the Apache libraries in the reference Windows runtime.
JARS = {
    "bcpkix-jdk15on-1.70.jar": "e5b9cb821df57f70b0593358e89c0e8d7266515da9d088af6c646f63d433c07c",
    "bcprov-jdk15on-1.70.jar": "8f3c20e3e2d565d26f33e8d4857a37d0d7f8ac39b62a7026496fcab1bdac30d4",
    "bcutil-jdk15on-1.70.jar": "52dc5551b0257666526c5095424567fed7dc7b00d2b1ba7bd52298411112b1d0",
    "commons-codec-1.15.jar": "b3e9f6d63a790109bf0d056611fbed1cf69055826defeb9894a71369d246ed63",
    "commons-collections4-4.4.jar": "1df8b9430b5c8ed143d7815e403e33ef5371b2400aadbe9bda0883762e0846d1",
    "commons-io-2.15.0.jar": "a328dad730921d197b6a9b195dffa00e41c974c2dac8fe37e84d31706bca7792",
    "commons-logging-1.2.jar": "daddea1ea0be0f56978ab3006b8ac92834afeefbd9b7e4e6316fca57df0fa636",
    "commons-math3-3.6.1.jar": "1e56d7b058d28b65abd256b8458e3885b674c1d588fa43cd7d1cbb9c7ef2b308",
    "fontbox-2.0.31.jar": "0d36d14d3a43fd7a7d8d84d317ed8201b9d16fcba75b27e54f6f39775348c032",
    "log4j-api-2.17.2.jar": "09351b5a03828f369cdcff76f4ed39e6a6fc20f24f046935d0b28ef5152f8ce4",
    "pdfbox-2.0.31.jar": "8a8d10b41961e69ffb8b7f6aa8936d34b96a8854aaf47a8cc081f4289120cef3",
    "poi-5.2.5.jar": "352e1b44a5777af2df3d7dc408cda9f75f932d0e0125fa1a7d336a13c0a663a7",
    "poi-scratchpad-5.2.5.jar": "233b279830c8c68ce57b3202164d5bcee53850a770883c4674cfb8d3dd52fc56",
    "SparseBitSet-1.3.jar": "f76b85adb0c00721ae267b7cfde4da7f71d3121cc2160c9fc00c0c89f8c53c8a",
    "slf4j-api-1.7.36.jar": "d3ef575e3e4979678dc01bf1dcce51021493b4d11fb7f1be8ad982877c16a1c0",
    "tika-core-1.14.jar": "6708c01d44378529afe509e19f0314bd65aa8d62c01ba577d1b6cdf7fcd5f3a7",
}


def prepare(jdk, jar_dir, profile):
    target = ROOT / "target" / profile
    target.mkdir(parents=True, exist_ok=True)
    destination = target / "ai-material-runtime"
    if destination.exists() and (destination.resolve() != destination or
                                 not (destination / "DEPENDENCIES.txt").is_file()):
        raise SystemExit(f"The generated bundle path is already in use: {destination}")

    # Keep tool options from user Java setups out of the generated bundle.
    env = {key: value for key, value in os.environ.items()
           if key.upper() not in {"_JAVA_OPTIONS", "JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "CLASSPATH"}}

    def tool(program, *args, capture=False):
        executable = program + (".exe" if os.name == "nt" else "")
        return subprocess.run([jdk / "bin" / executable, *args], env=env, check=True,
                              stdout=subprocess.PIPE if capture else None).stdout

    with tempfile.TemporaryDirectory(prefix="ai-material-build-", dir=target) as work:
        work = Path(work)
        bundle = work / destination.name
        libraries = bundle / "lib"
        libraries.mkdir(parents=True)
        for name, expected in JARS.items():
            jar = libraries / name
            shutil.copyfile(jar_dir / name, jar)
            if hashlib.sha256(jar.read_bytes()).hexdigest() != expected:
                raise SystemExit(f"Unexpected SHA-256 for {name}")
            # Retain packaged license and notice texts alongside unmodified jars.
            with zipfile.ZipFile(jar) as archive:
                for entry in archive.namelist():
                    leaf = entry.rsplit("/", 1)[-1]
                    if leaf.upper().startswith(("LICENSE", "NOTICE", "COPYING")) and ".class" not in leaf:
                        notices = bundle / "legal" / name
                        notices.mkdir(parents=True, exist_ok=True)
                        (notices / leaf).write_bytes(archive.read(entry))
        bouncy_license = tool("java", "-cp", libraries / "bcprov-jdk15on-1.70.jar",
                             "org.bouncycastle.LICENSE", capture=True)
        (bundle / "legal/BouncyCastle-LICENSE.txt").write_bytes(bouncy_license)
        shutil.copyfile(SOURCE.with_name("SparseBitSet-LICENSE.txt"), bundle / "legal/SparseBitSet-LICENSE.txt")
        classes = work / "classes"
        classes.mkdir()
        tool("javac", "--release", "17", "-cp", str(libraries / "*"), "-d", classes, SOURCE)
        tool("jar", "--create", "--file", bundle / "material-extractor.jar", "-C", classes, ".")
        tool("jlink", "--add-modules", "java.desktop,java.logging,java.naming,java.management,jdk.charsets,jdk.crypto.ec",
             "--strip-debug", "--no-header-files", "--no-man-pages", "--compress=2", "--output", bundle / "java")
        (bundle / "DEPENDENCIES.txt").write_text(
            "Local document extraction uses the following unmodified libraries.\n"
            + "\n".join(f"{name}  {digest}" for name, digest in JARS.items()) + "\n"
            "SparseBitSet license: https://github.com/brettwooldridge/SparseBitSet/blob/SparseBitSet-1.3/LICENSE\n"
            "The OpenJDK runtime image retains its java/legal notices.\n",
            encoding="utf-8",
        )
        shutil.copyfile(jdk / "release", bundle / "source-openjdk.release")
        # Keep the prior generated runtime usable if building a replacement fails.
        previous = work / "previous"
        if destination.exists():
            destination.rename(previous)
        try:
            bundle.rename(destination)
        except OSError:
            if previous.exists():
                previous.rename(destination)
            raise
    print(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jdk", required=True, type=Path, help="local redistributable OpenJDK 17+ home")
    parser.add_argument("--jar-dir", required=True, type=Path, help="verified original BOOT-INF/lib directory")
    parser.add_argument("--profile", choices=("debug", "release"), default="debug")
    args = parser.parse_args()
    prepare(args.jdk.resolve(strict=True), args.jar_dir.resolve(strict=True), args.profile)
