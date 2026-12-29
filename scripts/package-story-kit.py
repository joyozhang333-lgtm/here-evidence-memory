"""Build the bilingual site's offline kit from reviewed source and a pinned SDK.

Run from the repository root, after fetching and checking the v0.6.4 tarball.
Use --write-checksum only when intentionally updating the reviewed kit.
"""
import argparse
from hashlib import sha256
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

def build_import_kit():
    """Package the archive adapter separately. Both kits use the pinned SDK."""
    inputs = {name: Path(name).read_bytes() for name in [
        "LICENSE", "scripts/export-fixture.mjs", "examples/import/archive-demo.mjs",
        "examples/import/archive.mjs"
    ]}
    inputs["README.md"] = Path("examples/import/README.md").read_bytes()
    inputs["meetanew-zh.html"] = Path("site/zh/import/meetanew-zh.html").read_bytes()
    inputs["meetanew-en.html"] = Path("site/import/meetanew-en.html").read_bytes()
    inputs[tarball] = (out / tarball).read_bytes()
    name = "meetanew-import"
    for key in ["package.json", "package-lock.json"]:
        obj = json.loads((sources / key).read_bytes())
        obj["name"] = name
        if key == "package.json":
            obj["scripts"] = {"test": "node examples/import/archive-demo.mjs"}
        else:
            obj["packages"][""]["name"] = name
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

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write-checksum",action="store_true")
    update = parser.parse_args().write_checksum
    publish(archive, manifest, build(), update)
    migration = out / "meetanew-import.zip"
    publish(migration, out / (migration.name + ".sha256"), build_import_kit(), update)
