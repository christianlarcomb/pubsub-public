#!/bin/bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Download Hugging Face model locally for offline use
# This script downloads the model to api/cdnin/models/Falconsai--nsfw_image_detection
# and automatically removes training-only files (optimizer.pt, pytorch_model.bin)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODEL_NAME="Falconsai/nsfw_image_detection"
MODEL_DIR="${SCRIPT_DIR}/models/Falconsai--nsfw_image_detection"
VENV_DIR="${SCRIPT_DIR}/.venv"

echo "Downloading model: ${MODEL_NAME}"
echo "Target directory: ${MODEL_DIR}"

# Check if Python is available
if ! command -v python3 &> /dev/null; then
    echo "Error: python3 is not installed"
    exit 1
fi

# Create and activate virtual environment if it doesn't exist
if [ ! -d "${VENV_DIR}" ]; then
    echo "Creating virtual environment..."
    python3 -m venv "${VENV_DIR}"
fi

echo "Activating virtual environment..."
source "${VENV_DIR}/bin/activate"

# Install huggingface_hub in the virtual environment
if ! python3 -c "import huggingface_hub" 2>/dev/null; then
    echo "Installing huggingface_hub in virtual environment..."
    pip install --quiet huggingface_hub
fi

# Download the model
python3 << EOF
from huggingface_hub import snapshot_download
import os

model_name = "${MODEL_NAME}"
model_dir = "${MODEL_DIR}"

print(f"Downloading {model_name} to {model_dir}...")
os.makedirs(os.path.dirname(model_dir), exist_ok=True)

snapshot_download(
    repo_id=model_name,
    local_dir=model_dir,
    local_dir_use_symlinks=False
)

print(f"Model downloaded successfully to {model_dir}")
EOF

# Remove training-only files (not needed for inference)
echo ""
echo "Removing training-only files (not needed for inference)..."
TRAINING_FILES=(
    "optimizer.pt"
    "pytorch_model.bin"  # Redundant if model.safetensors exists
)

for file in "${TRAINING_FILES[@]}"; do
    file_path="${MODEL_DIR}/${file}"
    if [ -f "${file_path}" ]; then
        echo "  Removing: ${file}"
        rm -f "${file_path}"
    fi
done

echo ""
echo "Model download complete!"
echo "The model is now available at: ${MODEL_DIR}"
echo ""
echo "Files kept (needed for inference):"
echo "  - model.safetensors (model weights)"
echo "  - falconsai_yolov9_nsfw_model_quantized.pt (quantized model)"
echo "  - config.json, preprocessor_config.json (configuration)"
echo "  - labels.json (class labels)"
echo ""
echo "You can verify the download by checking:"
echo "  ls -lh ${MODEL_DIR}"
