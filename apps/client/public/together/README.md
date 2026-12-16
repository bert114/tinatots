# Together Booth background removal

`selfie_segmenter.tflite` is the unmodified [MediaPipe SelfieSegmenter square model](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Square) from [Google's version 1 download](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite).
See the [Apache 2.0 license](../accessories/MEDIAPIPE-LICENSE.txt) and [MediaPipe notices](../accessories/MEDIAPIPE-NOTICE.txt).

SHA-256 `191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b`

The private camera preview loads this file on demand and uses the local MediaPipe runtime in `/accessories/wasm`.
