extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	var kart: CharacterBody3D = scene.kart
	var visual: Node3D = kart.visual
	if visual.wheel_spinners.size() != 4 or visual.front_pivots.size() != 2 or not visual.get_node_or_null("MarcusDriver"):
		_fail("Driver or four-wheel visual assembly missing")
		return
	var planet: Node3D = null
	var script: Script = load("res://scripts/visuals/alien_planet.gd")
	for child in scene.track.get_children():
		if child.get_script() == script:
			planet = child
	if planet == null:
		_fail("Planet decor missing")
		return
	var shared_meshes := 0
	for child in planet.get_children():
		if child is MultiMeshInstance3D:
			shared_meshes += 1
	if shared_meshes < 3:
		_fail("Shared planet meshes missing")
		return
	scene.controls.started = true
	for i in 300:
		await physics_frame
	var wheel_angle: float = visual.wheel_spinners[0].rotation.x
	if absf(wheel_angle) < 0.05:
		_fail("Wheel did not rotate while driving")
		return
	scene.controls.touches[0] = scene.controls.buttons["right"].get_center()
	for i in 20:
		await physics_frame
	if absf(visual.front_pivots[0].rotation.y) < 0.05 or absf(visual.driver_rig.rotation.z) < 0.01:
		_fail("Steering wheel/driver lean did not animate")
		return
	scene.race.phase = "finished"
	for i in 40:
		await process_frame
	if visual.left_arm.rotation.x < 0.5 or visual.right_arm.rotation.x < 0.5:
		_fail("Victory pose did not animate")
		return
	print("PASS: original driver, four animated wheels, steering, lean, victory and shared planet meshes")
	quit(0)

func _fail(message: String) -> void:
	printerr("FAIL: ", message)
	quit(1)
