extends SceneTree
func _initialize() -> void:
	_run.call_deferred()
func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	var obstacle: Node3D = scene.obstacles
	var kart: CharacterBody3D = scene.kart
	obstacle.set_physics_process(false)
	kart.set_physics_process(false)
	scene.set_physics_process(false)
	if obstacle.hazards.size() != 5:
		_fail("Expected five avoidable crystals")
		return
	kart.global_position = obstacle.hazards[0].global_position + Vector3.UP
	kart.speed_setting = 10.0
	kart.velocity = Vector3(0, 0, -10)
	scene.race.phase = "ready"
	obstacle._physics_process(0.01)
	if obstacle.hit_count != 0:
		_fail("Hazard applied outside race")
		return
	scene.race.phase = "racing"
	obstacle._physics_process(0.01)
	if obstacle.hit_count != 1 or not is_equal_approx(kart.speed_setting, 4.0) or kart.obstacle_reaction <= 0.0:
		_fail("Crystal did not slow kart and trigger reaction")
		return
	obstacle._physics_process(0.2)
	if obstacle.hit_count != 1:
		_fail("Cooldown did not prevent repeated hits")
		return
	kart.global_position += Vector3(10, 0, 0)
	obstacle._physics_process(2.0)
	if obstacle.hit_count != 1:
		_fail("Crystal hit kart outside radius")
		return
	print("PASS: five crystal hazards, race gate, slowdown, reaction, cooldown and avoidance")
	quit(0)
func _fail(message: String) -> void:
	printerr("FAIL: ", message)
	quit(1)
