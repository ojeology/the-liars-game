extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _wait_frames(count: int) -> void:
	for i in count:
		await physics_frame

func _touch(control: Control, id: int, point: Vector2, down: bool) -> void:
	var event := InputEventScreenTouch.new()
	event.index = id
	event.position = point
	event.pressed = down
	control._input(event)

func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	var kart: CharacterBody3D = scene.kart
	var controls: Control = scene.controls
	var start_position := kart.global_position
	await _wait_frames(30)
	if Vector2(kart.global_position.x - start_position.x, kart.global_position.z - start_position.z).length() > 0.3:
		_fail("Kart moved before start")
		return
	_touch(controls, 9, controls.start_rect.get_center(), true)
	await _wait_frames(350)
	if not controls.started or kart.global_position.distance_to(start_position) < 2.0:
		_fail("Start or automatic acceleration failed")
		return
	_touch(controls, 0, controls.buttons["right"].get_center(), true)
	_touch(controls, 1, controls.buttons["drift"].get_center(), true)
	await _wait_frames(15)
	if kart.steering < 0.4 or not kart.drifting:
		_fail("Concurrent steering and drift failed")
		return
	_touch(controls, 1, controls.buttons["drift"].get_center(), false)
	await _wait_frames(3)
	if kart.drifting or kart.steering < 0.3:
		_fail("Releasing drift cancelled steering or failed to exit drift")
		return
	_touch(controls, 0, controls.buttons["right"].get_center(), false)
	var speed_before: float = kart.speed_setting
	_touch(controls, 2, controls.buttons["brake"].get_center(), true)
	await _wait_frames(35)
	if kart.speed_setting >= speed_before:
		_fail("Brake did not reduce speed")
		return
	_touch(controls, 2, controls.buttons["brake"].get_center(), false)
	var recoveries: int = kart.recovery_count
	kart.global_position.y = -20.0
	await _wait_frames(3)
	if kart.recovery_count <= recoveries or kart.global_position.y < 0.0:
		_fail("Fall recovery did not return kart to course")
		return
	print("PASS: start gate, acceleration, multitouch steering/drift, release, braking and fall recovery")
	quit(0)

func _fail(message: String) -> void:
	printerr("FAIL: ", message)
	quit(1)
