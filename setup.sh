#!/bin/bash
# One-time setup on a fresh machine (about 1-2 minutes). Safe to run again.
set -e
cd "$(dirname "$0")"
python3 -c "import kokoro_onnx, soundfile, scipy, playwright, cv2" 2>/dev/null || pip install --break-system-packages -q kokoro-onnx soundfile scipy playwright numpy pillow opencv-python-headless
mkdir -p models
B=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -s models/kokoro-v1.0.onnx ] || curl -sSL -o models/kokoro-v1.0.onnx $B/kokoro-v1.0.onnx
[ -s models/voices-v1.0.bin ] || curl -sSL -o models/voices-v1.0.bin $B/voices-v1.0.bin
test -x /usr/bin/google-chrome || { echo "MISSING /usr/bin/google-chrome"; exit 1; }
test -f /usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf || { echo "MISSING Poppins font"; exit 1; }
which ffmpeg >/dev/null || { echo "MISSING ffmpeg"; exit 1; }
python3 -c "
from kokoro_onnx import Kokoro; Kokoro('models/kokoro-v1.0.onnx','models/voices-v1.0.bin'); print('setup ok')"
