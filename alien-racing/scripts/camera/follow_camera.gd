extends Camera3D
var kart: CharacterBody3D

func _ready() -> void:
	current = true
	fov = 67.0

func _process(delta: float) -> void:
	if not kart:
		return
	var forward := -kart.global_transform.basis.z
	var desired := kart.global_position - forward * 9.0 + Vector3.UP * 5.6
	var blend := 1.0 - exp(-4.0 * delta)
	global_position = global_position.lerp(desired, blend)
	look_at(kart.global_position + forward * 7.0 + Vector3.UP * 0.4, Vector3.UP)
