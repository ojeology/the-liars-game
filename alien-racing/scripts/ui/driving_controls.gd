extends Control
## Multi-touch tracking keeps steering and drift/brake independent.
var touches: Dictionary = {}
var mouse_down := false
var mouse_position := Vector2.ZERO
var recovery_pending := false
var restart_pending := false
var race: Node
var kart: CharacterBody3D
var started := false
var start_rect := Rect2()
var normal_style: StyleBoxFlat
var active_style: StyleBoxFlat
var start_style: StyleBoxFlat
var buttons: Dictionary = {}

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	normal_style = _button_style(Color(0.06, 0.15, 0.19, 0.72), true)
	active_style = _button_style(Color(0.22, 0.62, 0.6, 0.92), true)
	start_style = _button_style(Color("ecaf64"), false)
	_layout_buttons()
	get_viewport().size_changed.connect(_layout_buttons)

func _button_style(color: Color, border: bool) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = color
	if border:
		style.border_color = Color(0.83, 0.96, 0.91, 0.85)
		style.set_border_width_all(2)
	style.set_corner_radius_all(16)
	return style

func _layout_buttons() -> void:
	var s := get_viewport_rect().size
	var w := clampf(s.x * 0.13, 90.0, 160.0)
	var h := clampf(s.y * 0.16, 80.0, 120.0)
	var gap := 14.0
	var bottom := s.y - h - 25.0
	start_rect = Rect2((s.x - 340.0) * 0.5, s.y * 0.54, 340.0, 78.0)
	buttons = {
		"left": Rect2(25, bottom, w, h),
		"right": Rect2(25 + w + gap, bottom, w, h),
		"drift": Rect2(s.x - 25 - 2 * w - gap, bottom, w, h),
		"brake": Rect2(s.x - 25 - w, bottom, w, h),
		"recover": Rect2(s.x - 165, 22, 140, 52),
		"restart": Rect2(s.x - 320, 22, 140, 52),
	}
	queue_redraw()

func _input(event: InputEvent) -> void:
	if not started:
		if event is InputEventScreenTouch and event.pressed and start_rect.has_point(event.position):
			started = true
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed and start_rect.has_point(event.position):
			started = true
		elif event is InputEventKey and event.pressed and event.keycode in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
			started = true
		return
	if race and race.phase == "finished":
		if event is InputEventScreenTouch and event.pressed and start_rect.has_point(event.position):
			restart_pending = true
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed and start_rect.has_point(event.position):
			restart_pending = true
		elif event is InputEventKey and event.pressed and event.keycode in [KEY_ENTER, KEY_KP_ENTER]:
			restart_pending = true
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index] = event.position
			if buttons.get("recover", Rect2()).has_point(event.position):
				recovery_pending = true
			if buttons.get("restart", Rect2()).has_point(event.position):
				restart_pending = true
		else:
			touches.erase(event.index)
	elif event is InputEventScreenDrag:
		touches[event.index] = event.position
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		mouse_down = event.pressed
		mouse_position = event.position
		if event.pressed and buttons.get("recover", Rect2()).has_point(event.position):
			recovery_pending = true
		if event.pressed and buttons.get("restart", Rect2()).has_point(event.position):
			restart_pending = true
	elif event is InputEventMouseMotion and mouse_down:
		mouse_position = event.position
	elif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_R:
		recovery_pending = true
	elif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_T:
		restart_pending = true

func _held(name: String) -> bool:
	var rect: Rect2 = buttons.get(name, Rect2())
	if mouse_down and rect.has_point(mouse_position):
		return true
	for point in touches.values():
		if rect.has_point(point):
			return true
	return false

func steer_value() -> float:
	var left := _held("left") or Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A)
	var right := _held("right") or Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D)
	return float(int(right) - int(left))

func brake_active() -> bool:
	return _held("brake") or Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S)

func drift_active() -> bool:
	return _held("drift") or Input.is_key_pressed(KEY_SHIFT) or Input.is_key_pressed(KEY_SPACE)

func consume_recovery() -> bool:
	var result := recovery_pending
	recovery_pending = false
	return result

func consume_restart() -> bool:
	var result := restart_pending
	restart_pending = false
	return result

func _format_time(seconds: float) -> String:
	if seconds <= 0.0:
		return "--:--.--"
	var hundredths := int(seconds * 100.0)
	return "%02d:%02d.%02d" % [int(hundredths / 6000), int(hundredths / 100) % 60, hundredths % 100]

func _process(_delta: float) -> void:
	queue_redraw()

func _draw() -> void:
	var font := ThemeDB.fallback_font
	draw_style_box(normal_style, Rect2(14, 10, 655, 72))
	var status := "ALIEN RACING  ·  THREE LAP TEST"
	if race:
		status = "LAP %d / 3    TIME %s    %d KM/H" % [race.current_lap, _format_time(race.total_time), roundi(Vector2(kart.velocity.x, kart.velocity.z).length() * 3.6) if kart else 0]
	draw_string(font, Vector2(25, 39), status, HORIZONTAL_ALIGNMENT_LEFT, -1, 26, Color.WHITE)
	var secondary := "PREV --:--.--    BEST --:--.--"
	if race:
		secondary = "LAP %s    PREV %s    BEST %s" % [_format_time(race.lap_time), _format_time(race.previous_lap), _format_time(race.best_lap)]
	draw_string(font, Vector2(25, 67), secondary, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Color("edf4e7"))
	if kart and kart.obstacle_reaction > 0.0:
		draw_string(font, Vector2(0, 120), "CRYSTAL HIT!", HORIZONTAL_ALIGNMENT_CENTER, get_viewport_rect().size.x, 28, Color("ffd184"))
	for key in ["left", "right", "drift", "brake", "recover", "restart"]:
		var r: Rect2 = buttons.get(key, Rect2())
		var active := _held(key)
		draw_style_box(active_style if active else normal_style, r)
		var text := {"left":"LEFT", "right":"RIGHT", "drift":"DRIFT", "brake":"BRAKE", "recover":"RECOVER", "restart":"RESTART"}[key] as String
		var font_size := 18 if key in ["recover", "restart"] else 23
		draw_string(font, r.position + Vector2(0, r.size.y * 0.5 + font_size * 0.35), text, HORIZONTAL_ALIGNMENT_CENTER, r.size.x, font_size, Color.WHITE)

	if not started:
		var screen := get_viewport_rect().size
		draw_rect(Rect2(Vector2.ZERO, screen), Color(0.02, 0.07, 0.11, 0.73))
		# A friendly front-facing portrait complements Pip's actual 3D driver model.
		var face := Vector2(screen.x * 0.5, screen.y * 0.17)
		draw_circle(face, 59.0, Color("403c68"))
		draw_line(face + Vector2(-20, -33), face + Vector2(-27, -58), Color("75d7ca"), 6.0, true)
		draw_line(face + Vector2(20, -33), face + Vector2(27, -58), Color("75d7ca"), 6.0, true)
		draw_circle(face + Vector2(-27, -60), 7.0, Color("f7b263"))
		draw_circle(face + Vector2(27, -60), 7.0, Color("f7b263"))
		draw_circle(face + Vector2(-43, -3), 16.0, Color("48ada9"))
		draw_circle(face + Vector2(43, -3), 16.0, Color("48ada9"))
		draw_circle(face, 43.0, Color("76d8cb"))
		for side in [-1.0, 1.0]:
			draw_circle(face + Vector2(side * 20.0, -4), 13.0, Color("fff6de"))
			draw_circle(face + Vector2(side * 20.0, -3), 6.0, Color("243b54"))
			draw_circle(face + Vector2(side * 18.0, -6), 2.2, Color.WHITE)
		draw_arc(face + Vector2(0, 10), 13.0, 0.15, PI - 0.15, 20, Color("356e77"), 3.0, true)
		draw_string(font, Vector2(0, screen.y * 0.35), "ALIEN RACING", HORIZONTAL_ALIGNMENT_CENTER, screen.x, 52, Color.WHITE)
		draw_string(font, Vector2(0, screen.y * 0.43), "DODGE THE CRYSTALS  ·  THREE LAPS", HORIZONTAL_ALIGNMENT_CENTER, screen.x, 23, Color("c1e6d8"))
		draw_style_box(start_style, start_rect)
		draw_string(font, start_rect.position + Vector2(0, 50), "TAP TO DRIVE", HORIZONTAL_ALIGNMENT_CENTER, start_rect.size.x, 26, Color("17363c"))

	elif race and race.phase == "countdown":
		var screen := get_viewport_rect().size
		draw_string(font, Vector2(0, screen.y * 0.40), str(ceili(race.countdown)), HORIZONTAL_ALIGNMENT_CENTER, screen.x, 90, Color("ffdf92"))
	elif race and race.phase == "finished":
		var screen := get_viewport_rect().size
		draw_rect(Rect2(Vector2.ZERO, screen), Color(0.02, 0.07, 0.11, 0.78))
		draw_string(font, Vector2(0, screen.y * 0.32), "RACE COMPLETE!", HORIZONTAL_ALIGNMENT_CENTER, screen.x, 48, Color.WHITE)
		draw_string(font, Vector2(0, screen.y * 0.40), "TOTAL %s    BEST LAP %s" % [_format_time(race.total_time), _format_time(race.best_lap)], HORIZONTAL_ALIGNMENT_CENTER, screen.x, 23, Color("c1e6d8"))
		draw_style_box(start_style, start_rect)
		draw_string(font, start_rect.position + Vector2(0, 50), "RACE AGAIN", HORIZONTAL_ALIGNMENT_CENTER, start_rect.size.x, 26, Color("17363c"))
