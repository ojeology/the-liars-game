extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var scene: Node3D = load("res://scenes/track/greybox.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	var race: Node = scene.race
	var track: Node3D = scene.track
	var test_path := "user://stage2-test-best.json"
	DirAccess.remove_absolute(ProjectSettings.globalize_path(test_path))
	race.best_path = test_path
	race.best_lap = 0.0
	race.begin(track.points[0], 1)
	race.advance(3.1, track.points[0], 1)
	if race.phase != "racing":
		_fail("Countdown did not start race")
		return
	var cp: Vector3 = track.points[20]
	var forward: Vector3 = (track.points[21] - track.points[19]).normalized()
	race.previous_position = cp + forward
	race.advance(0.1, cp - forward, 1)
	if race.next_checkpoint != 0:
		_fail("Reverse crossing counted")
		return
	race.previous_position = cp - forward
	race.advance(0.1, cp + forward, 2)
	if race.next_checkpoint != 0:
		_fail("Recovery teleport counted")
		return
	# Finish-line-only crossing cannot complete a lap.
	var finish: Vector3 = track.points[0]
	var finish_direction: Vector3 = (track.points[1] - track.points[79]).normalized()
	race.previous_position = finish - finish_direction
	race.advance(0.1, finish + finish_direction, 2)
	if race.current_lap != 1 or race.next_checkpoint != 0:
		_fail("Finish line counted without ordered checkpoints")
		return
	for lap in 3:
		for index in [20, 40, 60, 0]:
			var point: Vector3 = track.points[index]
			var direction: Vector3 = (track.points[(index + 1) % 80] - track.points[(index + 79) % 80]).normalized()
			race.previous_position = point - direction
			race.advance(1.0, point + direction, 2)
	if race.phase != "finished" or race.current_lap != 3 or race.best_lap <= 0.0 or race.previous_lap <= 0.0:
		_fail("Three ordered laps did not finish")
		return
	var best: float = race.best_lap
	var loaded: Node = Node.new()
	loaded.set_script(load("res://scripts/racing/race_manager.gd"))
	loaded.best_path = test_path
	root.add_child(loaded)
	if absf(loaded.best_lap - best) > 0.001:
		_fail("Best lap did not reload")
		return
	race.begin(track.points[0], 2)
	if race.phase != "countdown" or race.current_lap != 1 or race.total_time != 0.0 or race.best_lap != best:
		_fail("Restart did not reset race or preserve best")
		return
	DirAccess.remove_absolute(ProjectSettings.globalize_path(test_path))
	print("PASS: countdown, forward checkpoints, reverse/skip/recovery rejection, three laps, best-lap reload and restart")
	quit(0)

func _fail(message: String) -> void:
	printerr("FAIL: ", message)
	quit(1)
