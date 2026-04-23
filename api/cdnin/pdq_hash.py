#!/usr/bin/env python3
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import sys
import base64
import io
import numpy as np
from PIL import Image
import pdqhash
import json

def compute_pdq_from_base64(base64_str):
    try:
        # Decode base64 image data into bytes
        image_bytes = base64.b64decode(base64_str)
    except Exception as e:
        print("Error decoding base64:", e, file=sys.stderr)
        sys.exit(1)
    
    try:
        # Open image from bytes in memory using Pillow
        image = Image.open(io.BytesIO(image_bytes))
        image = image.convert("RGB")
    except Exception as e:
        print("Error opening image:", e, file=sys.stderr)
        sys.exit(1)
    
    # Convert Pillow image to NumPy array (pdqhash-python expects a NumPy array)
    image_np = np.array(image)
    
    try:
        # Compute PDQ hash. The compute() function returns a tuple (hash, quality)
        pdq_hash, quality = pdqhash.compute(image_np)
    except Exception as e:
        print("Error computing PDQ hash:", e, file=sys.stderr)
        sys.exit(1)
    
    return pdq_hash, quality

def main():
    # Read base64 data from standard input
    base64_data = sys.stdin.read().strip()

    # Required requirement
    if not base64_data:
        print("No image data provided", file=sys.stderr)
        sys.exit(1)
    
    # Process the image buffer
    pdq_hash, quality = compute_pdq_from_base64(base64_data)

    # Create a result dictionary
    result = {
        "pdq_hash": pdq_hash.tolist(),  # This can be a list of 0s and 1s, for example.
        "quality": quality
    }

    # Output the result as a JSON string
    print(json.dumps(result))

if __name__ == "__main__":
    main()
