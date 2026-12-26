extends Node3D
## Stage 1 test course: wide closed loop, deliberately simple collision geometry.
const COUNT := 80
const HALF_WIDTH := 8.0
var points: Array[Vector3] = []

func _ready() -> void:
	for i in COUNT:
		var t := TAU * float(i) / COUNT
		points.append(Vector3(sin(t) * (55.0 + 5.0 * cos(2.0 * t)), 0.0, -cos(t) * (38.0 + 3.0 * sin(t))))
	_build_ground()
	_build_road()
	_build_barriers()
	_build_lighting()

func _material(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 1.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m

func _normal_at(i: int) -> Vector3:
	var tangent: Vector3 = (points[(i + 1) % COUNT] - points[(i - 1 + COUNT) % COUNT]).normalized()
	return Vector3(-tangent.z, 0.0, tangent.x)

func _build_ground() -> void:
	var ground := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(450.0, 1.0, 450.0)
	shape.shape = box
	shape.position.y = -0.55
	ground.add_child(shape)
	add_child(ground)
	var visual := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = Vector3(450.0, 1.0, 450.0)
	visual.mesh = mesh
	visual.material_override = _material(Color("7d967a"))
	visual.position.y = -0.56
	add_child(visual)

func _ring_mesh(inner: float, outer: float, color: Color, y: float, dashed: bool = false) -> void:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var indices := PackedInt32Array()
	for i in COUNT:
		if dashed and i % 3 != 0:
			continue
		var j := (i + 1) % COUNT
		var base := verts.size()
		verts.append(points[i] + _normal_at(i) * inner + Vector3.UP * y)
		verts.append(points[i] + _normal_at(i) * outer + Vector3.UP * y)
		verts.append(points[j] + _normal_at(j) * inner + Vector3.UP * y)
		verts.append(points[j] + _normal_at(j) * outer + Vector3.UP * y)
		for k in 4:
			normals.append(Vector3.UP)
		indices.append_array(PackedInt32Array([base, base + 1, base + 2, base + 1, base + 3, base + 2]))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var visual := MeshInstance3D.new()
	visual.mesh = mesh
	visual.material_override = _material(color)
	add_child(visual)

func _build_road() -> void:
	_ring_mesh(-HALF_WIDTH, HALF_WIDTH, Color("515b67"), 0.0)
	_ring_mesh(-HALF_WIDTH + 0.45, -HALF_WIDTH + 0.7, Color("dce3d4"), 0.025)
	_ring_mesh(HALF_WIDTH - 0.7, HALF_WIDTH - 0.45, Color("dce3d4"), 0.025)
	_ring_mesh(-0.09, 0.09, Color("d9c976"), 0.03, true)
	# Start marker is a simple visual cue, not a lap counter at this stage.
	var marker := MeshInstance3D.new()
	var stripe := BoxMesh.new()
	stripe.size = Vector3(1.0, 0.035, HALF_WIDTH * 1.9)
	marker.mesh = stripe
	marker.material_override = _material(Color("e5e7df"))
	marker.position = points[0] + Vector3(0, 0.025, 0)
	add_child(marker)

func _build_barriers() -> void:
	var barrier_material := _material(Color("b8b7ad"))
	for side in [-1.0, 1.0]:
		for i in COUNT:
			var j := (i + 1) % COUNT
			var a: Vector3 = points[i] + _normal_at(i) * (HALF_WIDTH + 0.35) * side
			var b: Vector3 = points[j] + _normal_at(j) * (HALF_WIDTH + 0.35) * side
			var distance: float = a.distance_to(b)
			var body := StaticBody3D.new()
			body.position = (a + b) * 0.5 + Vector3.UP * 0.65
			body.rotation.y = atan2(b.x - a.x, b.z - a.z)
			var shape := CollisionShape3D.new()
			var box := BoxShape3D.new()
			box.size = Vector3(0.65, 1.3, distance + 0.25)
			shape.shape = box
			body.add_child(shape)
			var visual := MeshInstance3D.new()
			var mesh := BoxMesh.new()
			mesh.size = box.size
			visual.mesh = mesh
			visual.material_override = barrier_material
			body.add_child(visual)
			add_child(body)

func _build_lighting() -> void:
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -25, 0)
	light.light_energy = 1.0
	light.shadow_enabled = false
	add_child(light)
	var world := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("9dcad0")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("c5dfda")
	env.ambient_light_energy = 0.75
	world.environment = env
	add_child(world)

func nearest_safe_position(p: Vector3) -> Dictionary:
	var best := 0
	var best_distance := INF
	for i in COUNT:
		var d := Vector2(p.x - points[i].x, p.z - points[i].z).length_squared()
		if d < best_distance:
			best_distance = d
			best = i
	var direction: Vector3 = (points[(best + 1) % COUNT] - points[best]).normalized()
	return {"position": points[best] + Vector3.UP * 1.0, "direction": direction}
