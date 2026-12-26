extends Node3D
## Bright, avoidable crystal hazards. A hit slows the kart; it never blocks the road.
var track: Node3D
var kart: CharacterBody3D
var hazards: Array[Node3D] = []
var cooldown := 0.0
var hit_count := 0
var clock := 0.0

func _ready() -> void:
	var crystal_mat := StandardMaterial3D.new()
	crystal_mat.albedo_color = Color("fc826e")
	crystal_mat.emission_enabled = true
	crystal_mat.emission = Color("9a382b")
	crystal_mat.roughness = 0.5
	var base_mat := StandardMaterial3D.new()
	base_mat.albedo_color = Color("ffcd72")
	var core := SphereMesh.new()
	core.radius = 0.85
	core.height = 2.0
	core.radial_segments = 6
	core.rings = 3
	var base := CylinderMesh.new()
	base.top_radius = 1.15
	base.bottom_radius = 1.15
	base.height = 0.12
	base.radial_segments = 16
	# Alternating offsets leave a generous clear route around each obstacle.
	for spec in [[11, -3.5], [25, 3.5], [39, -3.5], [54, 3.5], [68, -3.5]]:
		var hazard := Node3D.new()
		hazard.name = "CrystalHazard"
		hazard.position = track.points[spec[0]] + track._normal_at(spec[0]) * spec[1]
		add_child(hazard)
		var marker := MeshInstance3D.new()
		marker.mesh = base
		marker.material_override = base_mat
		marker.position.y = 0.12
		hazard.add_child(marker)
		var gem := MeshInstance3D.new()
		gem.name = "Crystal"
		gem.mesh = core
		gem.material_override = crystal_mat
		gem.position.y = 1.2
		hazard.add_child(gem)
		hazards.append(hazard)

func _physics_process(delta: float) -> void:
	clock += delta
	cooldown = maxf(0.0, cooldown - delta)
	for hazard in hazards:
		var gem := hazard.get_node("Crystal") as Node3D
		gem.rotation.y += delta * 1.2
		gem.position.y = 1.2 + sin(clock * 2.0) * 0.15
	if cooldown > 0.0 or not kart or not kart.race or not kart.race.can_drive():
		return
	for hazard in hazards:
		var difference: Vector3 = kart.global_position - hazard.global_position
		if Vector2(difference.x, difference.z).length() < 1.65 and absf(difference.y) < 2.5:
			kart.hit_obstacle()
			hit_count += 1
			cooldown = 1.5
			break
