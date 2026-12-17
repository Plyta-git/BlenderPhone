"""Run in a separate factory-startup Blender UI with --enable-event-simulate. Quits that instance."""
from pathlib import Path
import sys
import traceback
import bpy

assert not bpy.app.background and not bpy.data.filepath
assert '--factory-startup' in sys.argv and '--enable-event-simulate' in sys.argv
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "BlenderPhone.zip"))
import blenderphone as bp

bpy.context.preferences.view.show_splash = False
bpy.context.preferences.use_preferences_save = False
bpy.context.preferences.filepaths.save_version = 0
(Path.cwd() / '.local').mkdir(exist_ok=True)
bpy.context.preferences.filepaths.temporary_directory = str(Path.cwd() / '.local')


def steps():
    bp.register()
    game = bp.game
    window = bpy.context.window
    game.window = window
    game.original = window.scene.session_uid
    game.sync(dict(session='x', phase='play', task='model', roundId='m', remaining=43000,
                   restrictions=list(bp.SHORTCUTS)))
    bpy.ops.mesh.primitive_cube_add()
    area = next(a for a in window.screen.areas if a.type == 'VIEW_3D')

    def key(letter, **kw):
        for value in (('NOTHING',) if letter == 'MOUSEMOVE' else ('PRESS', 'RELEASE')):
            window.event_simulate(type=letter, value=value,
                                  x=area.x + area.width // 2, y=area.y + area.height // 2, **kw)

    key('MOUSEMOVE')
    yield 0.3
    for letter, kw in [('D', dict(shift=True)), ('S', {}), ('Z', dict(ctrl=True))]:
        key(letter, **kw)
        yield 0.3
        assert len(window.scene.objects) == 1, (letter, list(window.scene.objects))
        assert not window.modal_operators[:], (letter, window.modal_operators[:])
    key('TAB')
    yield 0.3
    assert bpy.context.mode == 'EDIT_MESH'
    key('E')
    yield 0.3
    assert not window.modal_operators[:]
    key('TAB')
    yield 0.3
    game.keys = ()
    key('D', shift=True)
    yield 0.3
    assert len(window.scene.objects) == 2, list(window.scene.objects)
    key('ESC')
    yield 0.3
    bp.unregister()
    print("PASS: BlenderPhone simulated shortcuts", flush=True)


test = steps()


def run():
    try:
        return next(test)
    except StopIteration:
        pass
    except Exception:
        traceback.print_exc()
    bpy.ops.wm.quit_blender()
    return None


bpy.app.timers.register(run, first_interval=2)
