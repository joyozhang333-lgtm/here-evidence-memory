"""Build the bilingual site's offline kit from reviewed source and a pinned SDK.

Run from the repository root, after fetching and checking the v0.6.4 tarball.
Use --write-checksum only when intentionally updating the reviewed kit.
"""
import argparse
from hashlib import sha256, sha512
from base64 import b64encode
from tempfile import TemporaryDirectory
from subprocess import check_output
import tarfile
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo
import json
import stat

sources = Path("examples/which-story")
out = Path("site/downloads/v0.6.4")
archive = out / "meetanew-check-zh.zip"
manifest = out / (archive.name + ".sha256")
tarball = "here-evidence-memory-0.6.4.tgz"
prefix = "meetanew-check-zh/"
files = """
README.md protocol.md LOCK.sha256 cases.json fixture.mjs run.mjs
package.json package-lock.json observed.json choose.mjs choose.test.mjs
summarize.mjs verify.mjs research.md semantics.json encode.py
export-synthetic.mjs compare.py centering.py background.py
""".split()

def build():
    inputs = {name: (sources / name).read_bytes() for name in files}
    inputs.update({"LICENSE": Path("LICENSE").read_bytes(), tarball: (out / tarball).read_bytes()})
    for line in inputs["LOCK.sha256"].decode().splitlines():
        digest, name = line.split()
        if sha256(inputs[name]).hexdigest() != digest:
            raise ValueError("Unexpected input " + name)
    counts = json.loads(inputs["observed.json"])
    if counts["runnerSha256"] != sha256(inputs["run.mjs"]).hexdigest() or \
       counts["inputsSha256"] != sha256(inputs["LOCK.sha256"]).hexdigest():
        raise ValueError("Re-run the fixture before changing the kit")
    if inputs["observed.json"] != Path("site/benchmarks/whose.json").read_bytes():
        raise ValueError("Rebuild the website to match the published results")
    return bundle(prefix, inputs)

def bundle(prefix, inputs):
    data = BytesIO()
    # Uncompressed, fixed metadata and ordering for identical bytes on macOS and Linux.
    with ZipFile(data, "w") as zipfile:
        for name, contents in sorted(inputs.items()):
            info = ZipInfo(prefix + name, date_time=(2026, 12, 29, 16, 0, 0))
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | 0o644) << 16
            zipfile.writestr(info, contents)
    return data.getvalue()

def build_import_kit(candidate=None):
    """Keep the reviewed stable archive byte-identical. Match new previews to their own SDK."""
    inputs = {name: Path(name).read_bytes() for name in [
        "LICENSE", "scripts/export-fixture.mjs", "examples/import/archive-demo.mjs",
        "examples/import/archive.mjs"
    ]}
    if candidate:
        inputs["README.md"] = Path("examples/import/README.md").read_bytes()
        inputs["meetanew-zh.html"] = Path("site/zh/import/meetanew-zh.html").read_bytes()
        inputs["meetanew-en.html"] = Path("site/import/meetanew-en.html").read_bytes()
        for probe in ["examples/import/connect-demo.mjs", "examples/import/next-demo.mjs"]:
            inputs[probe] = Path(probe).read_bytes()
        version, package, payload = candidate
        inputs[package] = payload
    else:
        for filename in ("README.md", "meetanew-zh.html", "meetanew-en.html"):
            inputs[filename] = (Path("examples/import/stable-preview") / filename).read_bytes()
        inputs[tarball] = (out / tarball).read_bytes()
    name = "meetanew-import"
    for key in ["package.json", "package-lock.json"]:
        obj = json.loads((sources / key).read_bytes())
        obj["name"] = name
        if key == "package.json":
            obj["scripts"] = {"test": "node examples/import/archive-demo.mjs"}
        else:
            obj["packages"][""]["name"] = name
        if candidate:
            if key == "package.json":
                obj["scripts"]["test"] += " && node examples/import/connect-demo.mjs && node examples/import/next-demo.mjs"
                target = obj
            else:
                target = obj["packages"][""]
                obj["packages"]["node_modules/here-evidence-memory"].update(
                    version=version, resolved="file:" + package,
                    integrity="sha512-" + b64encode(sha512(payload).digest()).decode())
            target["dependencies"]["here-evidence-memory"] = "file:" + package
        inputs[key] = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode()
    return bundle(name + "/", inputs)

def publish(path, checksum, payload, update):
    line = (sha256(payload).hexdigest()+"  "+path.name+"\n").encode()
    if update:
        checksum.write_bytes(line)
    if checksum.read_bytes() != line:
        raise ValueError("The offline kit does not match its reviewed checksum")
    path.write_bytes(payload)
    print(line.decode().rstrip())

def preview():
    """Publish the exact reviewed rc.3 bytes while the website and docs evolve.

    Check a fresh offline pack against the local tree, then compare every
    runtime, adapter, type, manifest and license to the pinned download.
    """
    manifest = json.loads(Path("package.json").read_bytes())
    version = manifest["version"]
    if manifest["name"] != "here-evidence-memory" or not version or "/" in version or "\\" in version:
        raise ValueError("Invalid package identity")
    package = "here-evidence-memory-" + version + ".tgz"
    if version != "0.7.0-rc.3":
        raise ValueError("Pin the previous kit before moving the candidate")
    target = Path("site/downloads/preview") / version
    target.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        check_output(["npm", "pack", "--offline", "--ignore-scripts", "--pack-destination", tmp, "--json"])
        payload = (Path(tmp) / package).read_bytes()
    expected = {"package.json"}
    for item in manifest["files"]:
        file = Path(item)
        if file.is_dir():
            expected.update(str(x) for x in file.rglob("*") if x.is_file())
        else:
            expected.add(item)
    with tarfile.open(fileobj=BytesIO(payload), mode="r:gz") as archive:
        for row in archive:
            item = row.name.removeprefix("package/")
            if not row.isfile() or row.name != "package/" + item or item not in expected:
                raise ValueError("Unexpected entry in candidate SDK")
            if archive.extractfile(row).read() != Path(item).read_bytes():
                raise ValueError("Candidate SDK contents changed for " + item)
            expected.remove(item)
    if expected:
        raise ValueError("Candidate SDK is incomplete")
    kit = (target / "meetanew-import.zip").read_bytes()
    if sha256(kit).hexdigest() != "5a1aaead27ceed7e08fd83cca59dbb8610532cbfe35d0f32db619907cac9ae09":
        raise ValueError("The archived rc.3 kit changed")
    with ZipFile(BytesIO(kit)) as frozen:
        pinned = frozen.read("meetanew-import/" + package)
        if sha256(pinned).hexdigest() != "70448e57e4efc85dcacee46df8b253cb7e505bd9a31396db61765f7a3838610f":
            raise ValueError("The archived rc.3 package changed")
        current = build_import_kit((version, package, pinned))
        with ZipFile(BytesIO(current)) as local:
            if local.namelist() != frozen.namelist():
                raise ValueError("Unexpected change to the import kit layout")
            for name in local.namelist():
                if name in ("meetanew-import/README.md", "meetanew-import/meetanew-zh.html",
                            "meetanew-import/meetanew-en.html"):
                    continue  # These are the original offline instructions and inspectors.
                if local.read(name) != frozen.read(name):
                    raise ValueError("Roll a new preview before changing " + name)
    documents = {"package/" + name for name in (
        "README.md", "README.zh-CN.md", "docs/import.md",
        "docs/longmemeval.md", "docs/source-comparison.md")}
    with tarfile.open(fileobj=BytesIO(pinned), mode="r:gz") as old, \
         tarfile.open(fileobj=BytesIO(payload), mode="r:gz") as new:
        if sorted(old.getnames()) != sorted(new.getnames()):
            raise ValueError("Unexpected change to the SDK layout")
        for name in new.getnames():
            if name not in documents and old.extractfile(name).read() != new.extractfile(name).read():
                raise ValueError("Roll a new preview before changing " + name)
    downloads(target, package, pinned, kit)

def previous_preview():
    """Preserve the exact public rc.2 downloads at the original unversioned URLs."""
    target = Path("site/downloads/preview")
    package = "here-evidence-memory-0.7.0-rc.2.tgz"
    kit = (target / "meetanew-import.zip").read_bytes()
    if sha256(kit).hexdigest() != "43e18a109bd72ad45b09b8b001c521a8669f6f8050b5fe2e3e8c675d75399950":
        raise ValueError("The archived rc.2 kit changed")
    with ZipFile(BytesIO(kit)) as frozen:
        payload = frozen.read("meetanew-import/" + package)
    if sha256(payload).hexdigest() != "d861c81a259815d4d9d1669bb11cd4e9763fab283d10dc896f9167bdcff2f724":
        raise ValueError("The archived rc.2 package changed")
    downloads(target, package, payload, kit)

def downloads(target, package, payload, kit):
    lines = []
    for name, body in [(package, payload), ("meetanew-import.zip", kit)]:
        line = sha256(body).hexdigest() + "  " + name + "\n"
        file = target / name
        if not file.is_file() or file.read_bytes() != body:
            file.write_bytes(body)
        (target / (name + ".sha256")).write_text(line, encoding="utf8")
        lines.append(line)
        print(line.rstrip())
    (target / "SHA256SUMS.txt").write_text("".join(lines), encoding="utf8")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write-checksum",action="store_true")
    update = parser.parse_args().write_checksum
    publish(archive, manifest, build(), update)
    migration = out / "meetanew-import.zip"
    publish(migration, out / (migration.name + ".sha256"), build_import_kit(), update)
    previous_preview()
    preview()
