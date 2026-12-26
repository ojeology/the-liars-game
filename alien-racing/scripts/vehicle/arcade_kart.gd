extends CharacterBody3D
## Force-limited horizontal velocity and tunable grip, rather than rigid-body realism.
var settings: VehicleSettings
var touch_controls: Control
var track: Node3D
var race: Node
var speed_setting: float = 0.0
var steering: float = 0.0
var drifting: bool = false
var stuck_time: float = 0.0
var recovery_count: int = 0

func _ready() -> void:
	floor_snap_length = 0.5
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(1.5, 0.8, 2.4)
	shape.shape = box
	add_child(shape)
	_build_placeholder()

func _build_placeholder() -> void:
	_part(Vector3(1.6, 0.45, 2.5), Vector3(0, 0, 0), Color("dc824e"))
	_part(Vector3(1.05, 0.5, 1.1), Vector3(0, 0.48, 0.1), Color("546b79"))
	for x in [-0.9, 0.9]:
		for z in [-0.85, 0.85]:
			_part(Vector3(0.42, 0.55, 0.65), Vector3(x, -0.1, z), Color("262d35"))

func _part(size: Vector3, at: Vector3, color: Color) -> void:
	var part := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = size
	part.mesh = box
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.8
	part.material_override = material
	part.position = at
	add_child(part)

func _physics_process(delta: float) -> void:
	if not settings or not touch_controls or not track or not race:
		return
	if not touch_controls.started or not race.can_drive():
		velocity.x = 0.0
		velocity.z = 0.0
		speed_setting = 0.0
		velocity.y -= 28.0 * delta
		move_and_slide()
		return
	var wanted: float = touch_controls.steer_value()
	steering = move_toward(steering, wanted, settings.steering_response * delta)
	var braking: bool = touch_controls.brake_active()
	drifting = touch_controls.drift_active() and abs(steering) > 0.12 and speed_setting >= settings.drift_minimum_speed
	var cap := settings.maximum_speed
	if braking:
		speed_setting = move_toward(speed_setting, 0.0, settings.braking_strength * delta)
	else:
		speed_setting = move_toward(speed_setting, cap, settings.acceleration * delta)
	var speed_factor := clampf(speed_setting / 8.0, 0.0, 1.0)
	var air_factor := 1.0 if is_on_floor() else settings.air_control
	rotation.y -= steering * settings.steering_strength * speed_factor * air_factor * delta
	var forward := -global_transform.basis.z
	var target := Vector2(forward.x, forward.z).normalized() * speed_setting
	var horizontal := Vector2(velocity.x, velocity.z)
	var grip := settings.drift_grip if drifting else settings.normal_grip
	horizontal = horizontal.lerp(target, clampf(grip * delta, 0.0, 1.0))
	velocity.x = horizontal.x
	velocity.z = horizontal.y
	velocity.y -= 28.0 * delta
	move_and_slide()
	if is_on_floor() and velocity.y < 0.0:
		velocity.y = -0.1
	var actual := Vector2(get_real_velocity().x, get_real_velocity().z).length()
	if not braking and actual < 0.7:
		stuck_time += delta
	else:
		stuck_time = 0.0
	if global_position.y < -5.0 or stuck_time >= settings.stuck_seconds or touch_controls.consume_recovery():
		recover()

func recover() -> void:
	var safe: Dictionary = track.nearest_safe_position(global_position)
	global_position = safe["position"]
	var direction: Vector3 = safe["direction"]
	rotation = Vector3(0.0, atan2(-direction.x, -direction.z), 0.0)
	velocity = Vector3.ZERO
	speed_setting = 0.0
	stuck_time = 0.0
	recovery_count += 1
