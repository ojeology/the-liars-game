extends Node3D
const ObstaclesScript = preload("res://scripts/track/space_obstacles.gd")
const TrackScript = preload("res://scripts/track/greybox_track.gd")
const KartScript = preload("res://scripts/vehicle/arcade_kart.gd")
const CameraScript = preload("res://scripts/camera/follow_camera.gd")
const ControlsScript = preload("res://scripts/ui/driving_controls.gd")
const RaceScript = preload("res://scripts/racing/race_manager.gd")
var kart: CharacterBody3D
var controls: Control
var track: Node3D
var race: Node
var obstacles: Node3D
var telemetry_timer := 0.0

func _ready() -> void:
	track = Node3D.new()
	track.set_script(TrackScript)
	add_child(track)
	race = Node.new()
	race.set_script(RaceScript)
	race.track = track
	add_child(race)
	var layer := CanvasLayer.new()
	add_child(layer)
	controls = Control.new()
	controls.set_script(ControlsScript)
	layer.add_child(controls)
	controls.race = race
	kart = CharacterBody3D.new()
	kart.set_script(KartScript)
	kart.settings = load("res://resources/vehicle_settings/default.tres")
	kart.touch_controls = controls
	kart.track = track
	kart.race = race
	add_child(kart)
	obstacles = Node3D.new()
	obstacles.set_script(ObstaclesScript)
	obstacles.track = track
	obstacles.kart = kart
	add_child(obstacles)
	controls.kart = kart
	kart.global_position = track.points[0] + Vector3.UP
	kart.recover()
	var camera := Camera3D.new()
	camera.set_script(CameraScript)
	camera.kart = kart
	add_child(camera)
	var forward := -kart.global_transform.basis.z
	camera.global_position = kart.global_position - forward * 6.8 + Vector3.UP * 4.3
	camera.look_at(kart.global_position + forward * 6.5 + Vector3.UP * 0.65, Vector3.UP)

func _physics_process(delta: float) -> void:
	if not kart or not controls or not race:
		return
	if controls.consume_restart():
		controls.started = true
		controls.touches.clear()
		controls.mouse_down = false
		kart.global_position = track.points[0] + Vector3.UP
		kart.recover()
		race.begin(kart.global_position, kart.recovery_count)
	elif controls.started and race.phase == "ready":
		race.begin(kart.global_position, kart.recovery_count)
	race.advance(delta, kart.global_position, kart.recovery_count)

func _process(delta: float) -> void:
	# Non-networked numeric telemetry makes browser playtests measurable.
	if OS.has_feature("web"):
		telemetry_timer += delta
		if telemetry_timer >= 0.05:
			telemetry_timer = 0.0
			var js := "window.AlienRacingTelemetry={x:%f,z:%f,yaw:%f,speed:%f,steering:%f,drifting:%s,recoveries:%d,started:%s,phase:'%s',lap:%d,checkpoint:%d,total:%f,best:%f};" % [kart.global_position.x, kart.global_position.z, kart.rotation.y, Vector2(kart.velocity.x, kart.velocity.z).length(), kart.steering, "true" if kart.drifting else "false", kart.recovery_count, "true" if controls.started else "false", race.phase, race.current_lap, race.next_checkpoint, race.total_time, race.best_lap]
			JavaScriptBridge.eval(js)
