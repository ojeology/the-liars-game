extends Node
## Ordered, directional checkpoints and a three-lap clock. No opponents.
const CHECKPOINTS := [20, 40, 60, 0]
const LAP_COUNT := 3
var track: Node3D
var phase := "ready"
var countdown := 3.0
var current_lap := 1
var next_checkpoint := 0
var total_time := 0.0
var lap_time := 0.0
var previous_lap := 0.0
var best_lap := 0.0
var previous_position := Vector3.ZERO
var previous_recoveries := 0
var best_path := "user://alien_racing_best_lap.json"

func _ready() -> void:
	_load_best()

func begin(start_position: Vector3, recoveries: int) -> void:
	phase = "countdown"
	countdown = 3.0
	current_lap = 1
	next_checkpoint = 0
	total_time = 0.0
	lap_time = 0.0
	previous_lap = 0.0
	previous_position = start_position
	previous_recoveries = recoveries

func can_drive() -> bool:
	return phase == "racing"

func advance(delta: float, position_now: Vector3, recoveries: int) -> void:
	if phase == "countdown":
		countdown = maxf(0.0, countdown - delta)
		previous_position = position_now
		previous_recoveries = recoveries
		if countdown <= 0.0:
			phase = "racing"
		return
	if phase != "racing":
		return
	total_time += delta
	lap_time += delta
	# A reset is a teleport, never a legitimate finish-line crossing.
	if recoveries != previous_recoveries:
		previous_position = position_now
		previous_recoveries = recoveries
		return
	if track.crossed_checkpoint(CHECKPOINTS[next_checkpoint], previous_position, position_now):
		next_checkpoint += 1
		if next_checkpoint >= CHECKPOINTS.size():
			_finish_lap()
	previous_position = position_now
	previous_recoveries = recoveries

func _finish_lap() -> void:
	previous_lap = lap_time
	if best_lap <= 0.0 or lap_time < best_lap:
		best_lap = lap_time
		_save_best()
	lap_time = 0.0
	next_checkpoint = 0
	if current_lap >= LAP_COUNT:
		phase = "finished"
	else:
		current_lap += 1

func _load_best() -> void:
	if not FileAccess.file_exists(best_path):
		return
	var f := FileAccess.open(best_path, FileAccess.READ)
	if f == null:
		return
	var data: Variant = JSON.parse_string(f.get_as_text())
	if data is Dictionary and data.get("version", 0) == 1:
		var value: Variant = data.get("best_lap", 0)
		if (value is float or value is int) and float(value) > 0.0 and float(value) < 86400.0:
			best_lap = float(value)

func _save_best() -> void:
	var f := FileAccess.open(best_path, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify({"version": 1, "best_lap": best_lap}))
		f.close()
