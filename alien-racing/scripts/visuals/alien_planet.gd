extends Node3D
## Original decorative art; low-poly shared meshes and no extra collision bodies.
var track: Node3D
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	rng.seed = 0xA11E77
	_build_scattered_rocks()
	_build_plants()
	_build_landmarks()
	_build_start_arch()
	_build_moons()

func _material(color: Color, use_vertex := false, unshaded := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 1.0
	m.vertex_color_use_as_albedo = use_vertex
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m

func _multimesh(mesh: Mesh, positions: Array[Transform3D], colors: Array[Color]) -> void:
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.use_colors = true
	multi.mesh = mesh
	multi.instance_count = positions.size()
	for i in positions.size():
		multi.set_instance_transform(i, positions[i])
		multi.set_instance_color(i, colors[i])
	var node := MultiMeshInstance3D.new()
	node.multimesh = multi
	node.material_override = _material(Color.WHITE, true)
	add_child(node)

func _roadside(index: int, side: float, distance: float) -> Vector3:
	return track.points[index] + track._normal_at(index) * side * distance

func _build_scattered_rocks() -> void:
	var mesh := SphereMesh.new()
	mesh.radius = 1.0
	mesh.height = 2.0
	mesh.radial_segments = 8
	mesh.rings = 4
	var transforms: Array[Transform3D] = []
	var colors: Array[Color] = []
	var palette := [Color("a58bc1"), Color("dba9bd"), Color("7d87b3"), Color("c59fc9")]
	for i in 54:
		var point := _roadside((i * 37) % track.COUNT, -1.0 if i % 2 == 0 else 1.0, 14.0 + rng.randf_range(0.0, 23.0))
		var scale := Vector3(rng.randf_range(1.0, 2.7), rng.randf_range(1.4, 3.8), rng.randf_range(0.9, 2.3))
		point.y = scale.y * 0.65 - 0.1
		var basis := Basis(Vector3.UP, rng.randf_range(0.0, TAU)) * Basis.from_scale(scale)
		transforms.append(Transform3D(basis, point))
		colors.append(palette[i % palette.size()])
	_multimesh(mesh, transforms, colors)

func _build_plants() -> void:
	var stem_mesh := CylinderMesh.new()
	stem_mesh.top_radius = 0.22
	stem_mesh.bottom_radius = 0.34
	stem_mesh.height = 2.0
	stem_mesh.radial_segments = 7
	var bulb_mesh := SphereMesh.new()
	bulb_mesh.radius = 1.0
	bulb_mesh.height = 2.0
	bulb_mesh.radial_segments = 10
	bulb_mesh.rings = 5
	var stems: Array[Transform3D] = []
	var tops: Array[Transform3D] = []
	var stem_colors: Array[Color] = []
	var top_colors: Array[Color] = []
	var palette := [Color("f1a0a2"), Color("8be2ca"), Color("e1b3f2"), Color("ffd184")]
	for i in 42:
		var point := _roadside((i * 29 + 5) % track.COUNT, 1.0 if i % 2 == 0 else -1.0, 13.0 + rng.randf_range(0.0, 20.0))
		var height := rng.randf_range(1.5, 3.5)
		stems.append(Transform3D(Basis.from_scale(Vector3(1.0, height / 2.0, 1.0)), point + Vector3.UP * height * 0.5))
		tops.append(Transform3D(Basis.from_scale(Vector3(0.75, 0.45, 0.75) * rng.randf_range(0.8, 1.25)), point + Vector3.UP * height))
		stem_colors.append(Color("619c9f"))
		top_colors.append(palette[i % palette.size()])
	_multimesh(stem_mesh, stems, stem_colors)
	_multimesh(bulb_mesh, tops, top_colors)

func _box(parent: Node3D, size: Vector3, pos: Vector3, material: Material) -> void:
	var node := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	node.mesh = mesh
	node.material_override = material
	node.position = pos
	parent.add_child(node)

func _build_start_arch() -> void:
	var gate_index := 3
	var direction: Vector3 = (track.points[gate_index + 1] - track.points[gate_index - 1]).normalized()
	var arch := Node3D.new()
	arch.position = track.points[gate_index]
	arch.rotation.y = atan2(-direction.z, direction.x)
	add_child(arch)
	var violet := _material(Color("5c4c8a"))
	var coral := _material(Color("ffad81"), false, true)
	for side in [-1.0, 1.0]:
		_box(arch, Vector3(1.3, 6.2, 1.3), Vector3(0, 3.1, side * (track.HALF_WIDTH + 1.45)), violet)
		_box(arch, Vector3(1.45, 0.45, 1.45), Vector3(0, 4.9, side * (track.HALF_WIDTH + 1.45)), coral)
	_box(arch, Vector3(1.3, 0.8, track.HALF_WIDTH * 2.0 + 4.2), Vector3(0, 6.3, 0), violet)
	_box(arch, Vector3(1.35, 0.16, track.HALF_WIDTH * 2.0 + 3.0), Vector3(0, 6.35, 0), coral)

func _build_landmarks() -> void:
	var palette := [Color("f3ac9a"), Color("91ded1"), Color("ffd38c"), Color("c7ace9")]
	for n in 4:
		var i: int = (n * 20 + 12) % track.COUNT
		var base := _roadside(i, 1.0 if n % 2 == 0 else -1.0, 20.0)
		var structure := Node3D.new()
		structure.position = base
		add_child(structure)
		var dark := _material(Color("60567e"))
		var accent := _material(palette[n], false, true)
		_box(structure, Vector3(2.0, 5.5, 2.0), Vector3(0, 2.75, 0), dark)
		_box(structure, Vector3(2.5, 0.55, 2.5), Vector3(0, 5.2, 0), accent)
		var ring := MeshInstance3D.new()
		var torus := TorusMesh.new()
		torus.inner_radius = 1.8
		torus.outer_radius = 2.1
		torus.rings = 18
		torus.ring_segments = 6
		ring.mesh = torus
		ring.material_override = accent
		ring.position.y = 7.4
		ring.rotation.x = PI * 0.5
		structure.add_child(ring)

func _build_moons() -> void:
	var mesh := SphereMesh.new()
	mesh.radius = 14.0
	mesh.height = 28.0
	mesh.radial_segments = 16
	mesh.rings = 8
	for i in 2:
		var moon := MeshInstance3D.new()
		moon.mesh = mesh
		moon.material_override = _material(Color("f2b2a4") if i == 0 else Color("a6d9d0"), false, true)
		moon.position = Vector3(-150 if i == 0 else 140, 90 if i == 0 else 70, -170 if i == 0 else 150)
		moon.scale = Vector3.ONE * (1.0 if i == 0 else 0.55)
		add_child(moon)
