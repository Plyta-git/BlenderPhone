"""Build a reproducible legacy Blender add-on without cached or local files."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent
with ZipFile(root.parent / "BlenderPhone.zip", "w") as archive:
    for name in ("__init__.py", "bridge.py", "glb.py"):
        file = Path("blenderphone") / name
        code = (root / file).read_text(encoding="utf-8")
        compile(code, file.as_posix(), "exec")
        archive.writestr(ZipInfo(file.as_posix()), code.encode(), compress_type=ZIP_DEFLATED)
