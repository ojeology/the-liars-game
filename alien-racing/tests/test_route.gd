extends SceneTree
# Test-only steering heuristic; not an opponent or gameplay feature.
func _initialize() -> void:
	_run.call_deferred()
func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	var kart: CharacterBody3D = scene.kart
	var track: Node3D = scene.track
	var controls: Control = scene.controls
	controls.started = true
	var last := 0
	var progress := 0
	var max_recovery: int = kart.recovery_count
	for frame in 7500:
		await physics_frame
		var best := 0
		var best_distance := INF
		for i in track.COUNT:
			var d: float = Vector2(kart.global_position.x - track.points[i].x, kart.global_position.z - track.points[i].z).length_squared()
			if d < best_distance:
				best_distance = d
				best = i
		var diff: int = (best - last + track.COUNT) % track.COUNT
		if diff > track.COUNT / 2:
			diff -= track.COUNT
		progress += diff
		last = best
		var target: Vector3 = track.points[(best + 4) % track.COUNT] - kart.global_position
		var desired := atan2(-target.x, -target.z)
		var err := wrapf(desired - kart.rotation.y, -PI, PI)
		if err < -0.10:
			controls.touches[0] = controls.buttons["right"].get_center()
		elif err > 0.10:
			controls.touches[0] = controls.buttons["left"].get_center()
		else:
			controls.touches.erase(0)
		max_recovery = maxi(max_recovery, kart.recovery_count)
		if scene.race.phase == "finished":
			print("Autopilot completed three timed laps in ", frame, " frames; recoveries ", max_recovery - 1)
			quit(0 if max_recovery == 1 else 1)
			return
	print("Autopilot did not finish the race; progress segments: ",progress," recoveries: ",max_recovery-1)
	quit(1)
