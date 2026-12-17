"""Rebuild the Japanese reader using pinned assets from the GeDeng 2.2.0 release.

Only public, licensed resources are read. The input executable is never run.
The JS runtime always comes from this source tree, even for offline rebuilds.
"""
from pathlib import Path
from hashlib import sha256
import argparse
import base64

EXE_HASH = "c5579a656af082f50a6dc89f429b63a9eaa7bdc79a6cb985495b4f2ce10e9f65"
LEX = "study-lexicon.json.gz"
LIB = "reader-libs.js"
TOKENS = "ipadic.json"
ASSET_HASHES = {
    LIB: "1f8a53d6942319e242136f156752cf08ff31ae36e880a2865c1e49b5db7c7e62",
    TOKENS: "8fd9c9f4ecf42c73e0066a4b3d51a8d3a7fc0dac864de8d594881b35712559e7",
    LEX: "7cfda5c64433084f7782e61a590b188edcfe8dc93cceeb51d8db6c5457f6b829",
}
PREFIX = b"const packed = "


def verify(name, data, expected):
    actual = sha256(data).hexdigest()
    if actual != expected:
        raise ValueError(f"SHA-256 mismatch: {name} (got {actual})")
    return data


def from_release(exe):
    blob = verify(exe.name, exe.read_bytes(), EXE_HASH)
    # The public HTML resource in this exact release embeds both dictionaries.
    # Use byte markers, not JS evaluation. Do not import the release runtime.
    start = blob.index(b"/*\nJapanese tokenizer and pronunciation data\n")
    packed = blob.index(PREFIX, start)
    end = blob.index(b";\nconst extendedKana = {", packed)
    lex_start = blob.index(b'"lex":"') + len(b'"lex":"')
    lex_end = blob.index(b'"', lex_start)
    return {
        LIB: blob[start:packed],
        TOKENS: blob[packed + len(PREFIX):end],
        LEX: base64.b64decode(blob[lex_start:lex_end], validate=True),
    }


def rebuild(exe, out):
    cache = out / "reader-assets"
    if exe is None:
        resources = {name: (cache / name).read_bytes() for name in ASSET_HASHES}
    else:
        resources = from_release(exe)
    for name, digest in ASSET_HASHES.items():
        verify(name, resources[name], digest)

    runtime = Path(__file__).with_name("runtime.js").read_text(encoding="utf-8-sig")
    bundle = (
        resources[LIB] + PREFIX + resources[TOKENS]
        + b";\n" + runtime.encode("utf-8") + b"\n})();"
    )
    if b"</script" in bundle.lower():
        raise ValueError("Unexpected HTML script closing tag in reader bundle")
    if exe is not None:
        cache.mkdir(parents=True, exist_ok=True)
        for name, data in resources.items():
            (cache / name).write_bytes(data)
    (out / "reader.js").write_bytes(bundle)
    (out / LEX).write_bytes(resources[LEX])
    print(f"Reader rebuilt from source in {out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cached", action="store_true",
                        help="use verified reader-assets from an earlier build")
    parser.add_argument("exe", nargs="?", type=Path, help="GeDeng 2.2.0 Gedeng.exe")
    parser.add_argument("output", type=Path, help="directory for both generated files")
    args = parser.parse_args()
    if args.cached == (args.exe is not None):
        parser.error("provide either Gedeng.exe or --cached, then the output directory")
    try:
        rebuild(args.exe, args.output)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Cannot prepare reader: {exc}\n")
