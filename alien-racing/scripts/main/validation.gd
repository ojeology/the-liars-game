extends Control
## The only interaction in Stage 0: verify that touch reaches the app.

var touch_count: int = 0

@onready var touch_button: Button = $Center/Content/TouchButton
@onready var status: Label = $Center/Content/Status

func _ready() -> void:
	touch_button.pressed.connect(_on_touch_pressed)

func _on_touch_pressed() -> void:
	touch_count += 1
	status.text = "Touch count: %d" % touch_count
