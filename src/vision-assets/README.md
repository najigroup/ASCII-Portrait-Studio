# Offline face landmarks

The studio embeds the March 2023 [YuNet face detector](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) in [vision.js](../vision.js). Its convolution weights and biases are distributed under the [MIT license](LICENSE-YUNET.txt). The license also appears in the standalone HTML.

No model download, external runtime or camera permission is needed to detect landmarks in a photo. The JavaScript inference code uses the original little-endian float32 parameters. It builds the model graph directly and runs the convolution, pooling, upsampling and prediction steps on CPU.

## Behavior

- The detector prefers one large, high-confidence face. It works best with both eyes visible and the head upright.
- The eye coordinates come from the network. The lip center uses the two predicted mouth corners. The chin is an estimate based on the face box, mouth and head tilt. Coordinates are fractions of the original source width and height, in screen order.
- Background masking is a separate image-processing algorithm. It estimates the background from the colors along the image boundary. Paths through strong color changes cost more, and the face landmarks help protect the subject. A feathered mask multiplies the input alpha. The result is a canvas with a maximum long edge of 2048 pixels.
- Uniform backgrounds give the cleanest results. Busy scenes, compressed images, hair matching the backdrop or more than one person can leave gaps or extra background.

## Parameter provenance

The [original ONNX file](https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx) is 232,589 bytes.

| Data | SHA-256 |
| --- | --- |
| Original ONNX | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` |
| Embedded parameters before base64 encoding | `8d7aad4a3a8d576f27cbd98c662832a3adb2ece5f78ba91f18ef575c6b7ed6d6` |

For maintainers who want to verify the bytes, this optional Python example uses the ONNX package and a local copy of the original model. It excludes constants for reshape and resize operations. Neither Python nor ONNX is required to build or run the studio.

```python
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import onnx

path = Path("face_detection_yunet_2023mar.onnx")
print(sha256(path.read_bytes()).hexdigest())
graph = onnx.load(str(path)).graph
tensors = {item.name: item.raw_data for item in graph.initializer}
raw = b"".join(
    tensors[name]
    for node in graph.node if node.op_type == "Conv"
    for name in node.input[1:3]
)
assert len(raw) == 212416
print(sha256(raw).hexdigest())
encoded = b64encode(raw).decode("ascii")
```
