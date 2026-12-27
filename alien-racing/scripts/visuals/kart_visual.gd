extends Node3D
## Procedural Vanguard-inspired kart and Earth racer. Visual-only; no handling changes.
var kart: CharacterBody3D
var wheel_spinners: Array[Node3D] = []
var front_pivots: Array[Node3D] = []
var driver_rig: Node3D
var left_arm: Node3D
var right_arm: Node3D
var steering_wheel: Node3D
var engine_lights: Array[Node3D] = []
var time := 0.0
var paints: Dictionary = {}

func _ready() -> void:
	paints = {
		"hull": _material(Color("a81d52")),
		"deck": _material(Color("e6306e")),
		"trim": _material(Color("ffcb42")),
		"teal": _material(Color("13c8d2")),
		"skin": _material(Color("c4895b")),
		"skin_dark": _material(Color("744527")),
		"suit": _material(Color("e6eced")),
		"dark": _material(Color("202b43")),
		"tire": _material(Color("202631")),
		"hub": _material(Color("b9e9db")),
		"white": _material(Color("fff6de")),
		"pupil": _material(Color("243b54")),
		"glow": _material(Color("7af6dc"), true),
		"hair": _material(Color("382719")),
		"blue": _material(Color("263d70")),
		"orange": _material(Color("ee883c")),
		"lime": _material(Color("c5e52d")),
	}
	_build_kart()
	_build_driver()

func _material(color: Color, glow := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.72
	if glow:
		m.emission_enabled = true
		m.emission = color * 0.4
	return m

func _sphere(parent: Node3D, pos: Vector3, size: Vector3, paint: String) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 16
	sphere.rings = 8
	node.mesh = sphere
	node.material_override = paints[paint]
	node.position = pos
	node.scale = size
	parent.add_child(node)
	return node

func _box(parent: Node3D, pos: Vector3, size: Vector3, paint: String) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	node.mesh = mesh
	node.material_override = paints[paint]
	node.position = pos
	parent.add_child(node)
	return node

func _cylinder(parent: Node3D, pos: Vector3, radius: float, height: float, paint: String) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = height
	mesh.radial_segments = 14
	node.mesh = mesh
	node.material_override = paints[paint]
	node.position = pos
	parent.add_child(node)
	return node

func _rod(parent: Node3D, a: Vector3, b: Vector3, radius: float, paint: String) -> void:
	var difference := b - a
	var cylinder := _cylinder(parent, (a + b) * 0.5, radius, difference.length(), paint)
	cylinder.quaternion = Quaternion(Vector3.UP, difference.normalized())

func _build_kart() -> void:
	# Rounded racing hull, nose, cockpit rim and a distinctive split rear wing.
	_sphere(self, Vector3(0, 0.04, 0), Vector3(0.82, 0.28, 1.28), "deck")
	_sphere(self, Vector3(0, 0.24, -0.62), Vector3(0.69, 0.18, 0.60), "hull")
	_sphere(self, Vector3(0, 0.34, -0.99), Vector3(0.40, 0.09, 0.27), "teal")
	_sphere(self, Vector3(0, 0.24, 0.38), Vector3(0.70, 0.13, 0.68), "trim")
	_sphere(self, Vector3(0, 0.33, 0.30), Vector3(0.58, 0.11, 0.55), "dark")
	# Layered rear bumper, fins and tail lamps give the kart a recognizable silhouette.
	_box(self, Vector3(0, 0.10, 1.22), Vector3(1.42, 0.16, 0.18), "trim")
	for side in [-1.0, 1.0]:
		_sphere(self, Vector3(side * 0.53, 0.28, 1.15), Vector3(0.14, 0.09, 0.05), "glow")
		_box(self, Vector3(side * 0.61, 0.44, 0.83), Vector3(0.09, 0.31, 0.39), "hull")
	_box(self, Vector3(0, 0.35, 1.06), Vector3(1.42, 0.15, 0.27), "teal")
	_box(self, Vector3(-0.61, 0.43, 1.10), Vector3(0.12, 0.31, 0.35), "deck")
	_box(self, Vector3(0.61, 0.43, 1.10), Vector3(0.12, 0.31, 0.35), "deck")
	for side in [-1.0, 1.0]:
		_box(self, Vector3(side * 0.76, 0.12, 0.15), Vector3(0.18, 0.19, 1.35), "lime")
		_box(self, Vector3(side * 0.86, 0.22, 0.18), Vector3(0.10, 0.11, 1.45), "teal")
	for x in [-0.78, 0.78]:
		_sphere(self, Vector3(x, 0.03, -0.53), Vector3(0.20, 0.13, 0.47), "trim")
		var exhaust := _cylinder(self, Vector3(x * 0.53, 0.12, 1.10), 0.15, 0.42, "dark")
		exhaust.rotation.x = PI * 0.5
		var light := _sphere(self, Vector3(x * 0.53, 0.12, 1.33), Vector3(0.11, 0.11, 0.05), "glow")
		engine_lights.append(light)
	for x in [-0.87, 0.87]:
		for z in [-0.83, 0.83]:
			var pivot := Node3D.new()
			pivot.position = Vector3(x, -0.03, z)
			add_child(pivot)
			if z < 0:
				front_pivots.append(pivot)
			var spinner := Node3D.new()
			pivot.add_child(spinner)
			wheel_spinners.append(spinner)
			var tire := _cylinder(spinner, Vector3.ZERO, 0.34, 0.34, "tire")
			tire.rotation.z = PI * 0.5
			var hub := _cylinder(spinner, Vector3(signf(x) * 0.18, 0, 0), 0.19, 0.025, "hub")
			hub.rotation.z = PI * 0.5
			var center := _sphere(spinner, Vector3(signf(x) * 0.20, 0, 0), Vector3(0.025, 0.07, 0.07), "trim")
			center.name = "WheelHub"

func _build_driver() -> void:
	# Original procedural interpretation of Marcus in a white-and-blue racing suit.
	driver_rig = Node3D.new()
	driver_rig.name = "MarcusDriver"
	add_child(driver_rig)
	_sphere(driver_rig, Vector3(0, 0.70, 0.20), Vector3(0.33, 0.37, 0.24), "blue")
	_sphere(driver_rig, Vector3(0, 0.75, 0.31), Vector3(0.30, 0.31, 0.15), "suit")
	_box(driver_rig, Vector3(0, 0.75, 0.46), Vector3(0.12, 0.40, 0.05), "orange")
	_sphere(driver_rig, Vector3(0, 1.20, 0.13), Vector3(0.31, 0.34, 0.26), "skin")
	_sphere(driver_rig, Vector3(0, 1.43, 0.16), Vector3(0.34, 0.19, 0.28), "hair")
	for side in [-1.0, 1.0]:
		_sphere(driver_rig, Vector3(side * 0.31, 1.20, 0.12), Vector3(0.08, 0.10, 0.08), "skin")
		_sphere(driver_rig, Vector3(side * 0.12, 1.24, -0.10), Vector3(0.07, 0.08, 0.035), "white")
		_sphere(driver_rig, Vector3(side * 0.12, 1.24, -0.135), Vector3(0.035, 0.045, 0.02), "pupil")
		_sphere(driver_rig, Vector3(side * 0.23, 1.40, -0.05), Vector3(0.15, 0.15, 0.17), "hair")
		_sphere(driver_rig, Vector3(side * 0.25, 0.42, -0.40), Vector3(0.13, 0.13, 0.27), "blue")
		_sphere(driver_rig, Vector3(side * 0.25, 0.40, -0.62), Vector3(0.14, 0.11, 0.17), "orange")
	left_arm = _arm(-1.0)
	right_arm = _arm(1.0)
	steering_wheel = Node3D.new()
	steering_wheel.position = Vector3(0, 0.69, -0.56)
	driver_rig.add_child(steering_wheel)
	var rim := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 0.21
	torus.outer_radius = 0.27
	torus.rings = 16
	torus.ring_segments = 8
	rim.mesh = torus
	rim.material_override = paints["dark"]
	rim.rotation.x = PI * 0.5
	steering_wheel.add_child(rim)
	_sphere(steering_wheel, Vector3.ZERO, Vector3(0.07, 0.07, 0.05), "trim")

func _arm(side: float) -> Node3D:
	var arm := Node3D.new()
	arm.position = Vector3(side * 0.30, 0.84, 0.07)
	driver_rig.add_child(arm)
	_rod(arm, Vector3.ZERO, Vector3(side * 0.10, -0.12, -0.55), 0.085, "suit")
	_sphere(arm, Vector3(side * 0.10, -0.12, -0.55), Vector3(0.12, 0.10, 0.11), "skin")
	return arm

func _process(delta: float) -> void:
	if not kart:
		return
	time += delta
	var spin: float = Vector2(kart.get_real_velocity().x, kart.get_real_velocity().z).length() / 0.34 * delta
	for wheel in wheel_spinners:
		wheel.rotate_x(spin)
	for pivot in front_pivots:
		pivot.rotation.y = lerpf(pivot.rotation.y, -kart.steering * 0.42, minf(1.0, delta * 8.0))
	var lean: float = -kart.steering * (0.18 if kart.drifting else 0.08)
	if kart.obstacle_reaction > 0.0:
		lean += sin(time * 22.0) * 0.16 * kart.obstacle_reaction / 0.65
	driver_rig.rotation.z = lerpf(driver_rig.rotation.z, lean, minf(1.0, delta * 5.0))
	driver_rig.position.y = sin(time * 2.8) * 0.015
	steering_wheel.rotation.z = -kart.steering * 0.55
	var victory: bool = kart.race != null and kart.race.phase == "finished"
	left_arm.rotation.x = lerpf(left_arm.rotation.x, 1.05 if victory else 0.0, minf(1.0, delta * 5.0))
	right_arm.rotation.x = lerpf(right_arm.rotation.x, 1.05 if victory else 0.0, minf(1.0, delta * 5.0))
	for light in engine_lights:
		light.scale.x = 0.11 * (1.0 + 0.08 * sin(time * 5.0))
