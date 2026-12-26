extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	if ProjectSettings.get_setting("rendering/renderer/rendering_method") != "gl_compatibility":
		_fail("Compatibility renderer not selected")
		return
	if ProjectSettings.get_setting("display/window/handheld/orientation") != 4:
		_fail("Sensor landscape not selected")
		return
	var packed: PackedScene = load("res://scenes/main/validation.tscn")
	var scene: Node = packed.instantiate()
	root.add_child(scene)
	await process_frame
	var button: Button = scene.get_node("Center/Content/TouchButton")
	var status: Label = scene.get_node("Center/Content/Status")
	button.pressed.emit()
	button.pressed.emit()
	if status.text != "Touch count: 2":
		_fail("Touch button count did not update")
		return
	print("PASS: project settings, scene load and two button-press signals")
	quit(0)

func _fail(message: String) -> void:
	printerr("FAIL: ", message)
	quit(1)
