# Accessory assets

Sunglasses and cowboy-hat GLBs downloaded from Grab3D on 2026-12-13.

- https://grab3d.com/models/props/sunglasses/
- https://grab3d.com/models/props/cowboy-hat/

The model roots identify CC0-1.0 and Grab3D as their source. The files report Blender glTF exporter v5.2.39. The accompanying LICENSE.txt identifies procedural Blender creation. No Blender installation is needed at runtime.

The face_landmarker.task model comes from the official Google MediaPipe model bucket at https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task

MediaPipe project and model documentation are at https://github.com/google-ai-edge/mediapipe and https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker

The local wasm directory is copied from the installed SDK by the client predev and prebuild scripts. It is generated and excluded from Git. Runtime and model files load only after an accessory is selected and are excluded from service worker precaching.
