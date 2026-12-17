bl_info = {
    "name": "BlenderPhone",
    "author": "BlenderPhone",
    "version": (1, 0, 0),
    "blender": (4, 3, 0),
    "location": "3D View > Sidebar > BlenderPhone",
    "description": "Osobna scena gry, odliczanie i wysyłka GLB do pokoju",
    "category": "3D View",
}

import math
import textwrap
from time import monotonic

import blf
import bpy
from bpy.app.handlers import persistent

from . import glb
from .bridge import Bridge

ACTIVE = {"play", "grace", "collect"}
SHORTCUTS = {
    "undo": ("Z", "Cofnij • Ctrl Z"),
    "duplicate": ("D", "Duplikuj • Shift D"),
    "scale": ("S", "Skaluj • S"),
    "extrude": ("E", "Wyciągnij • E"),
}
HEARTBEAT = 8.0


def scene_by_id(uid):
    return next((s for s in bpy.data.scenes if s.session_uid == uid), None)


class Game:
    server = None
    status = ""
    session = None
    scene_id = None
    window = None
    original = None
    round_id = None
    prompt = ""
    keys = ()
    sent = False
    pending = None
    due = None
    last = 0
    close_requested = False
    display = None

    def start(self, context):
        self.server = Bridge(self.sync)
        self.window = context.window
        self.original = context.scene.session_uid
        self.status = "Wklej kod na stronie gry"
        self.copy_code(context)
        if not bpy.app.timers.is_registered(timer):
            bpy.app.timers.register(timer, first_interval=0.05)

    def copy_code(self, context):
        context.window_manager.clipboard = f"{self.server.port}-{self.server.secret}"

    def finish(self):
        self.keys = ()
        self.pending = self.due = None
        self.sent = False
        self.error = ""
        if self.scene_id:
            try:
                original = scene_by_id(self.original)
                if original and self.window.scene.session_uid == self.scene_id:
                    self.window.scene = original
            except (ReferenceError, RuntimeError):
                pass
        self.scene_id = self.round_id = None

    def stop(self, reason=""):
        self.finish()
        if self.server:
            self.server.close()
        self.server = self.window = self.session = None
        self.close_requested = False
        self.status = reason
        self.prompt = ""
        self.display = None

    def begin(self, msg):
        self.finish()
        self.old_ids = glb.initial_ids()
        scene = bpy.data.scenes.new("BlenderPhone")
        self.scene_id = scene.session_uid
        self.round_id = msg["roundId"]
        self.window.scene = scene
        self.auto_attempted = False
        if msg.get("previous") and msg.get("mode") in {"evolution", "pipeline"}:
            try:
                glb.load(scene, msg["previous"])
            except Exception:
                self.error = "Import GLB nieudany • spróbuj ręcznie ze strony"
        if bpy.ops.ed.undo_push.poll():
            bpy.ops.ed.undo_push(message="BlenderPhone • nowa scena gry")

    def sync(self, msg):
        session = msg.get("session")
        if not session or not isinstance(session, str) or self.session not in (None, session):
            return {"error": "Kod jest już używany. Rozłącz w Blenderze."}
        if msg.get("disconnect"):
            self.keys = ()
            self.close_requested = True
            return {}
        self.session = session
        self.last = monotonic()
        phase = msg.get("phase")
        self.prompt = str(msg.get("prompt") or "")[:512]
        if (phase not in ACTIVE or msg.get("task") != "model"
                or not msg.get("roundId")):
            self.finish()
            self.status = {
                "lobby": "Połączono • czekamy na start",
                "preview": "Zapamiętaj obiekt na stronie",
                "play": "Opisz model na stronie",
                "vote": "Głosowanie na stronie",
            }.get(phase, "Pokaz na stronie gry")
            return {}
        rid = msg["roundId"]
        if self.round_id != rid:
            if msg.get("submitted"):
                self.finish()
                self.status = "Model już wysłany"
                return {"loaded": rid}
            self.begin(msg)
        self.limit = min(glb.LIMIT, max(0, int(msg.get("maxBytes") or glb.LIMIT)))
        # Signed milliseconds in the host's play clock, including after zero.
        self.due = self.last + float(msg["remaining"]) / 1000 + 20
        self.sent = self.sent or bool(msg.get("submitted"))
        if self.sent:
            self.keys = ()
            self.status = "Model wysłany"
            self.error = ""
            self.pending = None
        else:
            self.keys = tuple(k for k in msg.get("restrictions", []) if k in SHORTCUTS)
            self.status = "Wysyłanie GLB…" if self.pending else "Scena gry"
            self.auto()
        result = {"loaded": rid}
        if self.pending:
            result.update(roundId=rid, model=self.pending)
        if self.error:
            result["error"] = self.error
        return result

    def can_send(self):
        return (self.scene_id and not self.sent and not self.pending and not self.close_requested
                and monotonic() - self.last < HEARTBEAT)

    def send(self):
        if not self.can_send():
            return
        try:
            scene = scene_by_id(self.scene_id)
            if not scene or self.window.scene != scene:
                raise ValueError("Wróć do sceny gry")
            with bpy.context.temp_override(window=self.window):
                self.pending = glb.export(scene, self.old_ids, self.limit)
            self.status = "Wysyłanie GLB…"
            self.error = ""
        except ValueError as exc:
            self.error = str(exc)
        except Exception:
            self.error = "Eksport nieudany • sprawdź scenę i spróbuj ponownie"

    def auto(self):
        if self.can_send() and not self.auto_attempted and monotonic() >= self.due:
            self.auto_attempted = True
            self.send()

    def clock(self):
        if self.due is None or self.sent or self.pending:
            return "", False
        seconds = math.ceil(self.due - monotonic())
        if seconds <= 0:
            return "Koniec czasu • autoeksport", True
        if seconds <= 20:
            return f"Automatyczna wysyłka za {seconds} s", True
        minutes, sec = divmod(seconds - 20, 60)
        return f"{minutes:02d}:{sec:02d}", False

    def redraw(self):
        state = (self.status, self.prompt, self.keys, self.clock(), self.scene_id, getattr(self, "error", ""))
        if state != self.display:
            self.display = state
            for window in bpy.context.window_manager.windows:
                for area in window.screen.areas:
                    if area.type == "VIEW_3D":
                        area.tag_redraw()


game = Game()


def timer():
    try:
        if game.server:
            if game.session and monotonic() - game.last >= HEARTBEAT:
                game.stop("Utracono połączenie • połącz ponownie")
            else:
                game.server.poll()
                if game.close_requested:
                    game.stop()
                elif game.session:
                    game.auto()
        game.redraw()
    except Exception:
        game.stop("Przerwano połączenie • połącz ponownie")
        game.redraw()
    if game.server:
        return 0.01 if game.server.clients else 0.05
    return None


class BP_OT_connect(bpy.types.Operator):
    bl_idname = "blenderphone.connect"
    bl_label = "Włącz i kopiuj kod"
    bl_description = "Zezwól na wysyłanie GLB z osobnych scen gry i skopiuj jednorazowy kod"

    def execute(self, context):
        try:
            if game.server:
                game.copy_code(context)
            else:
                game.start(context)
        except OSError:
            self.report({'ERROR'}, "Nie można otworzyć portu lokalnego")
            return {'CANCELLED'}
        self.report({'INFO'}, "Kod skopiowany • wklej na stronie gry")
        return {'FINISHED'}


class BP_OT_stop(bpy.types.Operator):
    bl_idname = "blenderphone.stop"
    bl_label = "Rozłącz"
    bl_description = "Odblokuj skróty, zatrzymaj autoeksport i wyłącz połączenie"

    def execute(self, context):
        game.stop()
        return {'FINISHED'}


class BP_OT_submit(bpy.types.Operator):
    bl_idname = "blenderphone.submit"
    bl_label = "Wyślij model"

    @classmethod
    def poll(cls, context):
        return bool(game.can_send() and context.scene and context.scene.session_uid == game.scene_id)

    def execute(self, context):
        game.send()
        if game.error:
            self.report({'ERROR'}, game.error)
            return {'CANCELLED'}
        return {'FINISHED'}


def blocked(key, context):
    return bool(key in game.keys and context.area and context.area.type == 'VIEW_3D'
                and context.scene and context.scene.session_uid == game.scene_id
                and monotonic() - game.last < HEARTBEAT)


def blocker(key):
    class Block(bpy.types.Operator):
        bl_idname = "blenderphone.block_" + key
        bl_label = "Sabotaż • " + SHORTCUTS[key][1]

        @classmethod
        def poll(cls, context):
            return blocked(key, context)

        def execute(self, context):
            self.report({'WARNING'}, self.bl_label)
            return {'FINISHED'}

    Block.__name__ = "BP_OT_block_" + key
    return Block


class BP_PT_panel(bpy.types.Panel):
    bl_label = "BlenderPhone"
    bl_idname = "BP_PT_panel"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'BlenderPhone'

    def draw(self, context):
        ui = self.layout
        if game.status:
            ui.label(text=game.status)
        if not game.server:
            box = ui.box()
            for line in ("Osobna scena na rundę.", "20 s po czasie wyśle GLB", "z widocznych siatek, krzywych,",
                         "tekstów 3D, kolorów i świateł.", "Bez tekstur i plików .blend.", "Graj w pustym projekcie."):
                box.label(text=line)
            ui.operator("blenderphone.connect", icon='COPYDOWN')
            return
        if not game.session:
            ui.operator("blenderphone.connect", text="Kopiuj kod ponownie", icon='COPYDOWN')
        if game.prompt:
            box = ui.box()
            for line in textwrap.wrap(game.prompt, max(18, int(context.region.width / 9))):
                box.label(text=line)
        if game.scene_id:
            scene = scene_by_id(game.scene_id)
            if scene and context.scene != scene:
                ui.label(text=f"Wróć do {scene.name}", icon='ERROR')
            if not scene:
                ui.label(text="Usunięto scenę gry", icon='ERROR')
            label, urgent = game.clock()
            if label:
                row = ui.row()
                row.alert = urgent
                row.label(text=label, icon='TIME')
            if game.keys:
                box = ui.box()
                box.label(text="Zablokowane skróty", icon='LOCKED')
                for key in game.keys:
                    box.label(text=SHORTCUTS[key][1])
            if game.error:
                for line in textwrap.wrap(game.error, 26):
                    ui.label(text=line, icon='ERROR')
            if not game.sent:
                ui.operator("blenderphone.submit", icon='EXPORT')
        ui.operator("blenderphone.stop", icon='X')


def overlay():
    """Keep the deadline visible even if the player hides the sidebar."""
    context = bpy.context
    if not game.scene_id or context.scene.session_uid != game.scene_id:
        return
    label, urgent = game.clock()
    scale = context.preferences.system.ui_scale
    right = context.region.width - max((r.width for r in context.area.regions if r.type == 'UI'), default=0)
    if right < 180:
        return
    text = label or game.status
    detail = game.error or ("Blokady: " + ", ".join(SHORTCUTS[k][1] for k in game.keys)
                             if game.keys else game.prompt)
    blf.enable(0, blf.SHADOW)
    blf.shadow(0, 5, 0, 0, 0, 1)
    blf.shadow_offset(0, 1, -1)
    for line, size, y, color in (
        (text, 22 if urgent else 17, 66, (1, .53, .14) if urgent else (.64, 1, .83)),
        (detail, 14, 43, (1, 1, 1)),
    ):
        blf.size(0, round(size * scale))
        if blf.dimensions(0, line)[0] > right - 90:
            line = textwrap.shorten(line, max(8, int((right - 90) / (size * scale * .6))), placeholder="…")
        x = max(40, (right - blf.dimensions(0, line)[0]) * .5)
        blf.position(0, x, y * scale, 0)
        blf.color(0, *color, 1)
        blf.draw(0, line)
    blf.disable(0, blf.SHADOW)


@persistent
def shutdown(*_):
    game.stop()


blockers = {key: blocker(key) for key in SHORTCUTS}
classes = (BP_OT_connect, BP_OT_stop, BP_OT_submit, BP_PT_panel, *blockers.values())
bindings = []
draw_handle = None


def register():
    global draw_handle
    for cls in classes:
        bpy.utils.register_class(cls)
    # Overlay shortcuts with poll conditions, never rewrite the user's keymap.
    config = bpy.context.window_manager.keyconfigs.addon
    if config:
        for name in ('Object Mode', 'Mesh', 'Curve', 'Sculpt', 'Pose', '3D View'):
            km = config.keymaps.new(name=name, space_type='VIEW_3D' if name == '3D View' else 'EMPTY')
            for key, (letter, _) in SHORTCUTS.items():
                kmi = km.keymap_items.new(blockers[key].bl_idname, letter, 'PRESS',
                                          ctrl=key == 'undo', shift=key == 'duplicate', head=True)
                bindings.append((km, kmi))
    draw_handle = bpy.types.SpaceView3D.draw_handler_add(overlay, (), 'WINDOW', 'POST_PIXEL')
    bpy.app.handlers.load_pre.append(shutdown)
    if hasattr(bpy.app.handlers, "exit_pre"):
        bpy.app.handlers.exit_pre.append(shutdown)


def unregister():
    shutdown()
    if bpy.app.timers.is_registered(timer):
        bpy.app.timers.unregister(timer)
    bpy.app.handlers.load_pre.remove(shutdown)
    if hasattr(bpy.app.handlers, "exit_pre"):
        bpy.app.handlers.exit_pre.remove(shutdown)
    bpy.types.SpaceView3D.draw_handler_remove(draw_handle, 'WINDOW')
    for km, kmi in bindings:
        km.keymap_items.remove(kmi)
    bindings.clear()
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)
