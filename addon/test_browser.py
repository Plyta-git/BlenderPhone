"""Background Blender half of test_browser.mjs."""
from pathlib import Path
import sys
import time

import bpy

assert bpy.app.background and not bpy.data.filepath
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "BlenderPhone.zip"))
import blenderphone as bp

bp.register()
game = bp.game
original = bpy.context.scene
game.server = bp.Bridge(game.sync)
game.window = bpy.context.window
game.original = original.session_uid
print(f"PAIR {game.server.port}-{game.server.secret}", flush=True)
started = time.monotonic()
built = False
while game.server and time.monotonic() - started < 85:
    bp.timer()
    if game.scene_id and not built:
        assert bpy.context.scene != original and not bpy.context.scene.objects
        bpy.ops.mesh.primitive_monkey_add()
        built = True
    time.sleep(.01)
assert built and bpy.context.scene == original and game.server is None
bp.unregister()
print("PASS", flush=True)
