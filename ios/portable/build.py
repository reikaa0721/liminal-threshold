"""Produce an unsigned arm64 IPA with LLVM on Linux. No Apple binaries are embedded."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import zipfile
from PIL import Image

work = Path(__file__).resolve().parents[1]
ios = work
project = ios.parent
tools = Path(os.environ.get("LLVM_BIN","/usr/bin"))
out = project / "build/portable"
if out.exists():
    shutil.rmtree(out)
app = out / "Payload/NamiFM.app"
app.mkdir(parents=True)

def tool(name):
    for folder in [tools, Path("/usr/bin")]:
        for suffix in ["-19", ""]:
            executable = folder / (name + suffix)
            if executable.is_file():
                return executable
    raise SystemExit(f"{name} missing. Install clang-19, lld-19 and llvm-19.")

# Text-based linker interfaces listing only used dynamic imports.
def framework(name, classes=(), symbols=()):
    stem = "/System/Library/Frameworks/" + name + ".framework/" + name
    return library(name, stem, symbols, classes)

def library(name, stem, symbols, classes=()):
    file = out / (name + ".tbd")
    lines = [
        "--- !tapi-tbd", "tbd-version: 4", "targets: [ arm64-ios ]",
        "install-name: " + stem, "exports:", "  - targets: [ arm64-ios ]",
    ]
    if symbols:
        lines.append("    symbols: [ " + ", ".join(symbols) + " ]")
    if classes:
        lines.append("    objc-classes: [ " + ", ".join(classes) + " ]")
    file.write_text("\n".join(lines + ["...", ""]))
    return file

libraries = [
    library("libSystem", "/usr/lib/libSystem.B.dylib", ["dyld_stub_binder"]),
    library("libobjc", "/usr/lib/libobjc.A.dylib", [
        "__objc_empty_cache", "_objc_alloc", "_objc_autoreleasePoolPop",
        "_objc_autoreleasePoolPush", "_objc_autoreleaseReturnValue", "_objc_msgSend",
        "_objc_msgSendSuper2", "_objc_release", "_objc_retain", "_objc_retainAutoreleasedReturnValue",
        "_objc_storeStrong", "_objc_unsafeClaimAutoreleasedReturnValue"
    ], ["NSObject"]),
    framework("CoreFoundation", symbols=["___CFConstantStringClassReference"]),
    framework("Foundation", ["NSBundle"], ["_NSStringFromClass"]),
    framework("AVFAudio", ["AVAudioSession"], ["_AVAudioSessionCategoryPlayback"]),
    framework("UIKit", ["UIViewController", "UIWindow", "UISceneConfiguration"], ["_UIApplicationMain"]),
    framework("WebKit", ["WKWebViewConfiguration", "WKWebView"]),
]

obj = out / "Radio.o"
binary = app / "NamiFM"
subprocess.run([tool("clang"), "-target", "arm64-apple-ios16.0", "-Os", "-fobjc-arc",
                "-Wall", "-Werror", "-c", work / "portable/Radio.m", "-o", obj], check=True)
subprocess.run([tool("ld64.lld"), "-arch", "arm64", "-platform_version", "ios", "16.0",
                "17.0", "-pie", "-no_adhoc_codesign", obj, *libraries, "-o", binary], check=True)
subprocess.run([tool("llvm-otool"), "-hvL", binary], check=True)
headers = subprocess.check_output([tool("llvm-otool"), "-l", binary], text=True)
assert "LC_BUILD_VERSION" in headers and "LC_CODE_SIGNATURE" not in headers
assert "minos 16.0" in headers

assert (project / "dist/index.html").exists(), "Run npm run build first"
shutil.copytree(project / "dist", app / "Web", ignore=shutil.ignore_patterns("*.mp3"))
info = plistlib.loads((ios / "Info.plist").read_bytes())
info["CFBundleSupportedPlatforms"] = ["iPhoneOS"]
info["CFBundleIcons"] = {"CFBundlePrimaryIcon":{"CFBundleIconFiles":["Icon60"]}}
info["CFBundleIcons~ipad"] = {"CFBundlePrimaryIcon":{"CFBundleIconFiles":["Icon60","Icon76","Icon83.5"]}}
image = Image.open(ios / "icon.png").convert("RGB")
for stem, size in {"Icon60@2x":120, "Icon60@3x":180, "Icon76@2x":152, "Icon83.5@2x":167}.items():
    image.resize((size,size), Image.Resampling.LANCZOS).save(app / (stem + ".png"))
(app / "Info.plist").write_bytes(plistlib.dumps(info))
ipa = project / "build/Nami-FM.ipa"
ipa.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(ipa, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
    for path in sorted(app.rglob("*")):
        if path.is_file():
            item = zipfile.ZipInfo(path.relative_to(out).as_posix())
            item.external_attr = (0o100755 if path == binary else 0o100644) << 16
            bundle.writestr(item, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(ipa) as bundle:
    assert bundle.testzip() is None
    assert bundle.read("Payload/NamiFM.app/NamiFM") == binary.read_bytes()
print(ipa)
