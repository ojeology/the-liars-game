extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	await physics_frame
	var track: Node3D = scene.track
	var state := root.world_3d.direct_space_state
	for i in range(0, track.COUNT, 4):
		var point: Vector3 = track.points[i] + Vector3.UP * 0.7
		var normal: Vector3 = track._normal_at(i)
		for side in [-1.0, 1.0]:
			var query := PhysicsRayQueryParameters3D.create(point, point + normal * 12.0 * side)
			query.exclude = [scene.kart.get_rid()]
			if state.intersect_ray(query).is_empty():
				printerr("FAIL: No barrier detected at segment ", i, " side ", side)
				quit(1)
				return
	print("PASS: raycast sampled both track barriers at 20 circuit locations")
	quit(0)
