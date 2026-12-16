"""Rebuild StarQue Java sources and check the classes and resources in BOOT-INF."""

import argparse
from collections import Counter
from copy import copy
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[2]
SCRATCH = ROOT / "target/workspace-test-artifacts"
REVIEW = Path(__file__).with_suffix(".json")
MODULES = {
    "boundless": "lib/boundless-1.2.1.2.jar",
    "basecomm": "lib/basecomm-1.1.1.jar",
    "image": "lib/image-1.0.0.jar",
    "astrostudy": "lib/astrostudy-1.0.0.jar",
    "astrostudycn": "lib/astrostudycn-1.0.0.jar",
    "astrostudyboot": "horosa-classes.jar",
}
INLINE_RESOURCES = {"basecomm", "astrostudy", "astrostudycn"}
TEXT_RESOURCES = {".json", ".properties", ".txt", ".xml", ".yaml", ".yml"}


def sha256(contents):
    return hashlib.sha256(contents).hexdigest()


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def git_blob(contents, algorithm):
    digest = hashlib.new(algorithm, f"blob {len(contents)}\0".encode())
    digest.update(contents)
    return digest.hexdigest()


def pinned_files(source, revision):
    def git(*args):
        return subprocess.check_output(["git", "--no-replace-objects", "-C", str(source), *args], timeout=30)

    commit = git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").decode().strip()
    algorithm = git("rev-parse", "--show-object-format").decode().strip()
    prefix = git("rev-parse", "--show-prefix").decode("utf-8").rstrip("\r\n") + "astrostudysrv/"
    listing = git("ls-tree", "-rz", "--full-tree", commit, "--", prefix)
    sources = {module: {} for module in MODULES}
    resources = {module: {} for module in MODULES}
    for row in listing.split(b"\0"):
        if not row:
            continue
        info, file = row.split(b"\t", 1)
        mode, kind, blob = info.decode().split()
        name = file.decode("utf-8").removeprefix(prefix)
        module, _, rest = name.partition("/src/main/")
        if not rest:
            continue
        if module not in MODULES:
            raise ValueError(f"Review the new reference Java module {module}")
        if kind != "blob" or mode not in ("100644", "100755"):
            raise ValueError(f"Nonregular reference Java path: {name}")
        folder, _, filename = rest.partition("/")
        if folder == "java" and filename.endswith(".java"):
            sources[module][filename] = blob
        elif folder == "resources" or (folder == "java" and module in INLINE_RESOURCES and filename.endswith(".json")):
            if filename in resources[module]:
                raise ValueError(f"Ambiguous reference resource: {name}")
            resources[module][filename] = blob
    if any(not files for files in sources.values()):
        raise ValueError("The pinned reference is missing a supported Java source module")
    return commit, algorithm, sources, resources


def classpath_hashes(boot):
    paths = [boot / "horosa-classes.jar", *sorted((boot / "lib").glob("*.jar"))]
    hashes = {}
    for file in paths:
        info = file.lstat()
        linked = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
        if linked or not stat.S_ISREG(info.st_mode) or file != file.resolve(strict=True):
            raise ValueError(f"Linked or nonregular JAR: {file}")
        hashes[file.relative_to(boot).as_posix()] = file_hash(file)
    if not set(MODULES.values()) <= hashes.keys():
        raise ValueError("The reference classpath is missing a supported Java module")
    return hashes


def original_sources(source, module, blobs, algorithm, target):
    files = []
    for name, expected in sorted(blobs.items()):
        working = source / "astrostudysrv" / module / "src/main/java" / name
        raw = working.read_bytes()
        if git_blob(raw, algorithm) != expected:
            raw = raw.replace(b"\r\n", b"\n")
            if git_blob(raw, algorithm) != expected:
                raise ValueError(f"Java source differs from the selected revision: {working.relative_to(source)}")
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(raw)
        files.append(destination)
    return files


def compile_sources(jdk, source_files, classpath, destination, args_file, *, parameters=False):
    def quoted(value):
        if any(char in value for char in ('"', "\n", "\r")):
            raise ValueError("Java audit path cannot contain an argument delimiter")
        return '"' + value + '"'

    destination.mkdir()
    cp = os.pathsep.join(path.as_posix() for path in classpath)
    args = [
        "-encoding", "UTF-8", "-proc:none", "-g", "-source", "17", "-target", "17",
        "-classpath", quoted(cp), "-d", quoted(destination.as_posix()),
    ]
    if parameters:
        args.append("-parameters")
    args.extend(quoted(path.as_posix()) for path in source_files)
    args_file.write_text("\n".join(args), encoding="utf-8")
    env = {key: value for key, value in os.environ.items()
           if key.upper() not in {"JDK_JAVAC_OPTIONS", "JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS"}}
    result = subprocess.run([str(jdk), "-J-Dfile.encoding=UTF-8", "@" + str(args_file)],
                            env=env, capture_output=True, encoding="utf-8", errors="replace", timeout=75)
    if result.returncode:
        raise ValueError(f"javac failed for {destination.name}: {result.stderr[-4000:]}")
    return {path.relative_to(destination).as_posix(): path.read_bytes() for path in destination.rglob("*.class")}


def compare_classes(jar_name, installed, rebuilt, allowed):
    exact, reviewed, issues = 0, [], []
    for name in sorted(installed.keys() | rebuilt.keys()):
        path = jar_name + "!/" + name
        if name not in installed:
            issues.append({"path": path, "reason": "class missing from package"})
        elif name not in rebuilt:
            issues.append({"path": path, "reason": "class missing from rebuild"})
        elif installed[name] == rebuilt[name]:
            exact += 1
        else:
            pair = {"packagedSha256": sha256(installed[name]), "rebuiltSha256": sha256(rebuilt[name])}
            review = allowed.get(path, {})
            if all(review.get(key) == digest for key, digest in pair.items()):
                reviewed.append({"path": path, **pair, "reason": review["reason"]})
            else:
                issues.append({"path": path, **pair, "reason": "changed class"})
    return {"exact": exact, "reviewedDifferences": reviewed, "issues": issues}


def compare_resources(jar_name, installed, pinned, algorithm):
    exact, line_endings, issues = 0, [], []
    for name in sorted(installed.keys() | pinned.keys()):
        path = jar_name + "!/" + name
        if name not in installed:
            issues.append({"path": path, "reason": "missing resource"})
        elif name not in pinned:
            issues.append({"path": path, "reason": "unexpected resource"})
        else:
            raw = installed[name]
            observed = git_blob(raw, algorithm)
            if observed == pinned[name]:
                exact += 1
            elif Path(name).suffix in TEXT_RESOURCES and git_blob(raw.replace(b"\r\n", b"\n"), algorithm) == pinned[name]:
                line_endings.append({"path": path, "gitBlob": pinned[name], "packagedBlob": observed})
            else:
                issues.append({"path": path, "reason": "changed resource"})
    return {"exact": exact, "lineEndings": line_endings, "issues": issues}


def jar_payload(path):
    with ZipFile(path) as jar:
        names = [entry.filename for entry in jar.infolist() if not entry.is_dir()]
        if len(names) != len(set(names)):
            raise ValueError(f"Duplicated packaged resource in {path.name}")
        classes = {name: jar.read(name) for name in names if name.endswith(".class")}
        resources = {name: jar.read(name) for name in names if name not in classes and
                     name != "META-INF/MANIFEST.MF" and not name.startswith("META-INF/maven/")}
    return classes, resources


def rebuild_jar(installed, output, classes, resources):
    entries = classes | resources
    directories = {
        parent.as_posix() + "/"
        for name in entries
        for parent in PurePosixPath(name).parents
        if parent.as_posix() != "."
    }
    with ZipFile(installed) as original, ZipFile(output, "x", compression=ZIP_DEFLATED) as rebuilt:
        rebuilt.comment = original.comment
        for entry in original.infolist():
            name = entry.filename
            if name in entries:
                rebuilt.writestr(copy(entry), entries.pop(name))
            elif entry.is_dir() or name == "META-INF/MANIFEST.MF" or name.startswith("META-INF/maven/"):
                directories.discard(name)
                rebuilt.writestr(copy(entry), original.read(entry))
        for name in sorted(directories):
            rebuilt.mkdir(name)
        for name, data in sorted(entries.items()):
            rebuilt.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)


def source_resources(source, module, pinned, algorithm, installed):
    root = source / "astrostudysrv" / module / "src/main"
    resources = {}
    for name, expected in sorted(pinned.items()):
        candidates = [root / "resources" / name]
        if module in INLINE_RESOURCES and name.endswith(".json"):
            candidates.append(root / "java" / name)
        paths = [candidate for candidate in candidates if candidate.is_file()]
        if len(paths) != 1:
            raise ValueError(f"Expected one original resource for {module}/{name}")
        raw = paths[0].read_bytes()
        text = paths[0].suffix in TEXT_RESOURCES
        if text and git_blob(raw, algorithm) != expected:
            raw = raw.replace(b"\r\n", b"\n")
        if git_blob(raw, algorithm) != expected:
            raise ValueError(f"Java resource differs from the selected revision: {module}/{name}")
        packaged = installed.get(name)
        if packaged == raw or (text and packaged is not None and
                              packaged.replace(b"\r\n", b"\n") == raw):
            raw = packaged
        resources[name] = raw
    return resources


def audit_package(source, revision, boot, jdk):
    commit, algorithm, sources, resources = pinned_files(source, revision)
    compiler_hash = file_hash(jdk)
    compiler_version = subprocess.check_output([str(jdk), "-version"], text=True, timeout=15).strip()
    packaged = classpath_hashes(boot)
    reviewed = json.loads(REVIEW.read_bytes())
    allowed = reviewed["classes"] if (reviewed["revision"] == commit and
                                      reviewed["compilerVersion"] == compiler_version) else {}
    dependencies = [boot / path for path in packaged if path not in MODULES.values()]
    issues, modules, owned_classes, owned_resources = [], {}, set(), set()
    if SCRATCH.resolve() != SCRATCH:
        raise ValueError("Java audit scratch must use the workspace test directory directly")
    SCRATCH.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="java-provenance-", dir=SCRATCH) as folder:
        scratch = Path(folder).resolve(strict=True)
        if scratch.parent != SCRATCH:
            raise ValueError("Unexpected temporary Java directory")
        compiled = []
        for module, jar in MODULES.items():
            source_files = original_sources(source, module, sources[module], algorithm, scratch / "src" / module)
            output = scratch / module
            rebuilt = compile_sources(jdk, source_files, [*compiled, *dependencies], output, scratch / "javac.args",
                                      parameters=module == "astrostudyboot")
            compiled.append(output)
            classes, files = jar_payload(boot / jar)
            for duplicate in sorted(owned_classes & classes.keys()):
                issues.append({"path": jar + "!/" + duplicate, "reason": "duplicate application class"})
            owned_classes.update(classes)
            owned_resources.update(files)
            c = compare_classes(jar, classes, rebuilt, allowed)
            r = compare_resources(jar, files, resources[module], algorithm)
            issues.extend(c.pop("issues"))
            issues.extend(r.pop("issues"))
            modules[module] = {"jar": jar, "sources": len(source_files), "classes": c, "resources": r}
    owned = owned_classes | owned_resources
    for jar in dependencies:
        with ZipFile(jar) as archive:
            for name in sorted(owned.intersection(archive.namelist())):
                issues.append({"path": jar.name + "!/" + name, "reason": "dependency shadows application entry"})
    if packaged != classpath_hashes(boot) or compiler_hash != file_hash(jdk):
        raise ValueError("Reference JARs or compiler changed during comparison")
    return {
        "schemaVersion": 1, "revision": commit, "bootInf": str(boot),
        "compiler": {"path": str(jdk), "sha256": compiler_hash, "version": compiler_version},
        "matching": not issues, "jars": packaged, "modules": modules, "issues": issues,
    }


def rebuild_package(source, revision, installed, jdk, target):
    workspace_target = (ROOT / "target").resolve(strict=True)
    parent = target.parent.resolve(strict=True)
    target = parent / target.name
    if not parent.is_relative_to(workspace_target) or target.exists() or target.is_symlink():
        raise ValueError("Rebuild requires a fresh BOOT-INF directory under workspace target/")
    if parent.is_relative_to(installed) or parent.is_relative_to(source):
        raise ValueError("Rebuild output must stay outside the inputs")
    commit, algorithm, sources, resources = pinned_files(source, revision)
    before = classpath_hashes(installed)
    compiler_hash = file_hash(jdk)
    with tempfile.TemporaryDirectory(prefix="java-rebuild-", dir=parent) as folder:
        scratch = Path(folder)
        staged = scratch / "BOOT-INF"
        (staged / "lib").mkdir(parents=True)
        dependencies = []
        for name, expected in before.items():
            if name not in MODULES.values():
                destination = staged / name
                shutil.copyfile(installed / name, destination)
                if file_hash(destination) != expected:
                    raise ValueError(f"Copied dependency differs from installed JAR: {name}")
                dependencies.append(destination)

        compiled = []
        for module, name in MODULES.items():
            source_files = original_sources(source, module, sources[module], algorithm, scratch / "src" / module)
            classes_dir = scratch / module
            classes = compile_sources(jdk, source_files, [*compiled, *dependencies], classes_dir,
                                      scratch / "javac.args", parameters=module == "astrostudyboot")
            compiled.append(classes_dir)
            _, packaged = jar_payload(installed / name)
            resource_files = source_resources(source, module, resources[module], algorithm, packaged)
            rebuild_jar(installed / name, staged / name, classes, resource_files)

        report = audit_package(source, commit, staged, jdk)
        if before != classpath_hashes(installed) or compiler_hash != report["compiler"]["sha256"]:
            raise ValueError("Installed JARs or compiler changed during rebuild")
        if not report["matching"]:
            report["bootInf"] = None
            return report
        target.mkdir()
        try:
            for entry in staged.iterdir():
                entry.rename(target / entry.name)
        except OSError:
            shutil.rmtree(target)
            raise
    report["bootInf"] = str(target)
    report["rebuild"] = {"installedBootInf": str(installed), "installedJars": before}
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--boot-inf", type=Path, required=True)
    parser.add_argument("--javac", type=Path, required=True)
    parser.add_argument("--rebuild-boot-inf", type=Path, metavar="FRESH_OUTPUT",
                        help="rebuild source-owned JARs using the installed classpath and audit the result")
    args = parser.parse_args()
    if args.boot_inf.is_symlink() or args.javac.is_symlink():
        raise ValueError("Pass the actual BOOT-INF and compiler paths")
    inputs = (args.reference_root.resolve(strict=True), args.revision,
              args.boot_inf.resolve(strict=True), args.javac.resolve(strict=True))
    report = (rebuild_package(*inputs, args.rebuild_boot_inf) if args.rebuild_boot_inf
              else audit_package(*inputs))
    print(json.dumps(report, indent=2))
    return int(not report["matching"])


if __name__ == "__main__":
    sys.exit(main())
