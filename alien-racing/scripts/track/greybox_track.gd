extends Node3D
## Wide closed circuit; art is separate and collision geometry stays simple.
const PlanetScript = preload("res://scripts/visuals/alien_planet.gd")
const COUNT := 80
const HALF_WIDTH := 8.0
var points: Array[Vector3] = []

func _ready() -> void:
	for i in COUNT:
		var t := TAU * float(i) / COUNT
		points.append(Vector3(sin(t) * (55.0 + 5.0 * cos(2.0 * t)) + 4.0 * sin(3.0 * t), 0.0, -cos(t) * (38.0 + 3.0 * sin(t)) + 3.0 * sin(2.0 * t)))
	_build_ground()
	_build_road()
	_build_barriers()
	_build_lighting()
	var planet := Node3D.new()
	planet.set_script(PlanetScript)
	planet.track = self
	add_child(planet)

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
	visual.material_override = _material(Color("a88da9"))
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
	_ring_mesh(-HALF_WIDTH, HALF_WIDTH, Color("364363"), 0.0)
	_ring_mesh(-HALF_WIDTH + 0.45, -HALF_WIDTH + 0.7, Color("8bded5"), 0.025)
	_ring_mesh(HALF_WIDTH - 0.7, HALF_WIDTH - 0.45, Color("8bded5"), 0.025)
	_ring_mesh(-0.09, 0.09, Color("f5c67e"), 0.03, true)
	# Checkerboard start/finish line, perpendicular to the local road direction.
	var direction: Vector3 = (points[1] - points[COUNT - 1]).normalized()
	var normal := _normal_at(0)
	var dark := _material(Color("222d36"))
	var light := _material(Color("f4f4e9"))
	for row in 2:
		for column in 12:
			var tile := MeshInstance3D.new()
			var mesh := BoxMesh.new()
			mesh.size = Vector3(0.7, 0.045, HALF_WIDTH * 2.0 / 12.0)
			tile.mesh = mesh
			tile.material_override = light if (row + column) % 2 == 0 else dark
			tile.rotation.y = atan2(-direction.z, direction.x)
			tile.position = points[0] + direction * (float(row) - 0.5) * 0.7 + normal * ((float(column) + 0.5) * HALF_WIDTH * 2.0 / 12.0 - HALF_WIDTH) + Vector3.UP * 0.045
			add_child(tile)

func _build_barriers() -> void:
	# Share visual meshes across the whole circuit; physics boxes are unchanged.
	var mesh := BoxMesh.new()
	mesh.size = Vector3.ONE
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.mesh = mesh
	multi.instance_count = COUNT * 2
	var stripe := MultiMesh.new()
	stripe.transform_format = MultiMesh.TRANSFORM_3D
	stripe.mesh = mesh
	stripe.instance_count = COUNT * 2
	var instance := 0
	for side in [-1.0, 1.0]:
		for i in COUNT:
			var j := (i + 1) % COUNT
			var a: Vector3 = points[i] + _normal_at(i) * (HALF_WIDTH + 0.35) * side
			var b: Vector3 = points[j] + _normal_at(j) * (HALF_WIDTH + 0.35) * side
			var length: float = a.distance_to(b) + 0.25
			var angle := atan2(b.x - a.x, b.z - a.z)
			var middle := (a + b) * 0.5
			var body := StaticBody3D.new()
			body.position = middle + Vector3.UP * 0.65
			body.rotation.y = angle
			var shape := CollisionShape3D.new()
			var box := BoxShape3D.new()
			box.size = Vector3(0.65, 1.3, length)
			shape.shape = box
			body.add_child(shape)
			add_child(body)
			multi.set_instance_transform(instance, Transform3D(Basis(Vector3.UP, angle) * Basis.from_scale(box.size), body.position))
			stripe.set_instance_transform(instance, Transform3D(Basis(Vector3.UP, angle) * Basis.from_scale(Vector3(0.68, 0.13, length)), middle + Vector3.UP * 1.27))
			instance += 1
	var visible_barriers := MultiMeshInstance3D.new()
	visible_barriers.multimesh = multi
	visible_barriers.material_override = _material(Color("62547d"))
	add_child(visible_barriers)
	var visible_stripes := MultiMeshInstance3D.new()
	visible_stripes.multimesh = stripe
	visible_stripes.material_override = _material(Color("f7b18d"))
	add_child(visible_stripes)

func crossed_checkpoint(index: int, from: Vector3, to: Vector3) -> bool:
	var center: Vector3 = points[index]
	var direction: Vector3 = (points[(index + 1) % COUNT] - points[(index - 1 + COUNT) % COUNT]).normalized()
	var before := (from - center).dot(direction)
	var after := (to - center).dot(direction)
	if before >= 0.0 or after < 0.0:
		return false
	var fraction := -before / (after - before)
	var crossing := from.lerp(to, fraction)
	return absf((crossing - center).dot(_normal_at(index))) <= HALF_WIDTH + 0.5

func _build_lighting() -> void:
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -25, 0)
	light.light_energy = 1.0
	light.shadow_enabled = false
	add_child(light)
	var world := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var atmosphere := ProceduralSkyMaterial.new()
	atmosphere.sky_top_color = Color("667bb3")
	atmosphere.sky_horizon_color = Color("f3bac5")
	atmosphere.ground_bottom_color = Color("806b91")
	atmosphere.ground_horizon_color = Color("f3bac5")
	sky.sky_material = atmosphere
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("e2e5ff")
	env.ambient_light_energy = 0.85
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
