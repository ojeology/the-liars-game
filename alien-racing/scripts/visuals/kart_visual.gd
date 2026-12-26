extends Node3D
## Original low-poly kart and its driver, Pip. Visual-only: no collision/handling changes.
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
		"hull": _material(Color("453c79")),
		"deck": _material(Color("7062ad")),
		"trim": _material(Color("f7b263")),
		"teal": _material(Color("54c8bf")),
		"skin": _material(Color("76d8cb")),
		"skin_dark": _material(Color("48ada9")),
		"suit": _material(Color("e97561")),
		"dark": _material(Color("202b43")),
		"tire": _material(Color("202631")),
		"hub": _material(Color("b9e9db")),
		"white": _material(Color("fff6de")),
		"pupil": _material(Color("243b54")),
		"glow": _material(Color("7af6dc"), true),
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
	_sphere(self, Vector3(0, 0.04, 0), Vector3(0.82, 0.28, 1.28), "hull")
	_sphere(self, Vector3(0, 0.24, -0.62), Vector3(0.69, 0.18, 0.60), "deck")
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
	# Pip: a small teal alien with a wide head, panoramic side eyes and antennae.
	driver_rig = Node3D.new()
	driver_rig.name = "PipDriver"
	add_child(driver_rig)
	_sphere(driver_rig, Vector3(0, 0.67, 0.22), Vector3(0.36, 0.40, 0.27), "suit")
	# Backpack and racing stripe distinguish Pip from the seat at chase distance.
	_box(driver_rig, Vector3(0, 0.78, 0.42), Vector3(0.42, 0.48, 0.13), "dark")
	_box(driver_rig, Vector3(0, 0.80, 0.50), Vector3(0.12, 0.30, 0.04), "teal")
	_sphere(driver_rig, Vector3(0, 0.78, 0.42), Vector3(0.24, 0.28, 0.06), "trim")
	_sphere(driver_rig, Vector3(0, 1.29, 0.16), Vector3(0.48, 0.36, 0.31), "skin")
	# Fins and two side-mounted eyes remain readable from a rear chase camera.
	for side in [-1.0, 1.0]:
		_sphere(driver_rig, Vector3(side * 0.45, 1.40, 0.16), Vector3(0.25, 0.14, 0.15), "skin_dark")
		_sphere(driver_rig, Vector3(side * 0.43, 1.32, 0.23), Vector3(0.16, 0.17, 0.15), "white")
		_sphere(driver_rig, Vector3(side * 0.48, 1.33, 0.36), Vector3(0.065, 0.085, 0.035), "pupil")
		_sphere(driver_rig, Vector3(side * 0.49, 1.36, 0.39), Vector3(0.022, 0.026, 0.015), "white")
		_rod(driver_rig, Vector3(side * 0.19, 1.54, 0.13), Vector3(side * 0.26, 1.79, 0.12), 0.035, "skin_dark")
		_sphere(driver_rig, Vector3(side * 0.26, 1.79, 0.12), Vector3(0.09, 0.09, 0.09), "trim")
		# Short boots are modelled at the forward footwell.
		_sphere(driver_rig, Vector3(side * 0.27, 0.40, -0.44), Vector3(0.14, 0.13, 0.24), "dark")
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
