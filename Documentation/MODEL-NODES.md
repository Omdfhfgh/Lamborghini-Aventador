# Vehicle node map

The GLB uses metres, +Y up, and +Z forward. `asset-manifest.json` contains every exported node, material, animation, dimension, and triangle count.

| Component | GLB nodes | Browser control |
| --- | --- | --- |
| Vehicle root and body | `Aventador_LP700_4`, `BODY_SHELL` | Paint updates the body material; the root moves during driving |
| Chassis | `Chassis_Carbon_Tub`, `Underbody_Aero_Tray` | Static structure |
| Scissor doors | `Door_L_Pivot`, `Door_R_Pivot` | Independent and paired door controls; door animation clips |
| Front luggage lid | `Hood_Pivot`, `Front_Hood` | Hood control and animation clip |
| Engine lid and V12 | `Engine_Cover_Pivot`, `Engine_Block`, `V12_Center_Cover` | Engine detail control and animation clip |
| Front steering | `Steer_FL`, `Steer_FR`, `Steering_Wheel_Pivot` | Driving input turns front wheels and steering wheel |
| Wheels | `Wheel_FL_Spin`, `Wheel_FR_Spin`, `Wheel_RL_Spin`, `Wheel_RR_Spin` | Driving rotates wheels; separate wheel animation clips |
| Brakes and tires | `Brake_Disc_FL`, `Brake_Caliper_FL`, `Tire_FL` and matching `FR`, `RL`, `RR` nodes | Visible brake hardware and wheel motion |
| Headlamps | `Headlight_Y_Outer_L`, `Headlight_Y_Inner_L`, `Headlight_Projector_L` and matching `R` nodes | Headlight and high-beam emission |
| Rear lamps | `Rear_Y_L_0`, `Rear_Indicator_L`, matching `R` nodes | Tail, brake, and signal emission |
| Interior | `Seat_Driver`, `Seat_Passenger`, `Dashboard_Faceted`, `Steering_Wheel_Pivot` | Cockpit camera and steering |

Material names used by the app include `Body_Paint`, `Rim_Alloy`, `Rim_Machined_Edge`, `Headlight_Emission`, `Taillight_Emission`, `Indicator_Left_Emission`, `Indicator_Right_Emission`, and `Dashboard_Display`.
