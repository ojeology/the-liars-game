extends Node3D
const TrackScript = preload("res://scripts/track/greybox_track.gd")
const KartScript = preload("res://scripts/vehicle/arcade_kart.gd")
const CameraScript = preload("res://scripts/camera/follow_camera.gd")
const ControlsScript = preload("res://scripts/ui/driving_controls.gd")
var kart: CharacterBody3D
var controls: Control
var track: Node3D
var telemetry_timer := 0.0

func _ready() -> void:
	track = Node3D.new()
	track.set_script(TrackScript)
	add_child(track)
	var layer := CanvasLayer.new()
	add_child(layer)
	controls = Control.new()
	controls.set_script(ControlsScript)
	layer.add_child(controls)
	kart = CharacterBody3D.new()
	kart.set_script(KartScript)
	kart.settings = load("res://resources/vehicle_settings/default.tres")
	kart.touch_controls = controls
	kart.track = track
	add_child(kart)
	controls.kart = kart
	kart.global_position = track.points[0] + Vector3.UP
	kart.recover()
	var camera := Camera3D.new()
	camera.set_script(CameraScript)
	camera.kart = kart
	add_child(camera)
	var forward := -kart.global_transform.basis.z
	camera.global_position = kart.global_position - forward * 9.0 + Vector3.UP * 5.6
	camera.look_at(kart.global_position + forward * 7.0, Vector3.UP)

func _process(delta: float) -> void:
	# Non-networked numeric telemetry makes browser playtests measurable.
	if OS.has_feature("web"):
		telemetry_timer += delta
		if telemetry_timer >= 0.25:
			telemetry_timer = 0.0
			var js := "window.AlienRacingTelemetry={x:%f,z:%f,speed:%f,steering:%f,drifting:%s,recoveries:%d,started:%s};" % [kart.global_position.x, kart.global_position.z, Vector2(kart.velocity.x, kart.velocity.z).length(), kart.steering, "true" if kart.drifting else "false", kart.recovery_count, "true" if controls.started else "false"]
			JavaScriptBridge.eval(js)
