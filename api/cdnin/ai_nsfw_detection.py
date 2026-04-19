#!/usr/bin/env python3
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import sys
import json
import io
import base64
from pathlib import Path
from transformers import pipeline
from PIL import Image

MODEL_DIR = Path(__file__).resolve().parent / "models" / "Falconsai--nsfw_image_detection"

def classify_nsfw_from_bytes(image_bytes):
    if not MODEL_DIR.is_dir():
        raise FileNotFoundError(f"Local NSFW model directory not found: {MODEL_DIR}")

    classifier = pipeline(
        "image-classification",
        model=str(MODEL_DIR),
        local_files_only=True
    )
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    results = classifier(image)
    return results

def main():
    # Read base64 data from standard input
    base64_data = sys.stdin.read().strip()

    if not base64_data:
        print("No image data provided", file=sys.stderr)
        sys.exit(1)
    
    # Decode the base64 string into bytes
    try:
        image_bytes = base64.b64decode(base64_data)
    except Exception as e:
        print("Error decoding base64 data:", e, file=sys.stderr)
        sys.exit(1)
    
    # Perform classification on the decoded image bytes
    results = classify_nsfw_from_bytes(image_bytes)

    # Output the classification as JSON
    print(json.dumps(results[1], indent=2))

if __name__ == "__main__":
    main()
