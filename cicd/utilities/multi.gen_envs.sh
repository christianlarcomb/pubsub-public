#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Generate env files from *.template.env (overwrites outputs).
#
# Default behavior (no flags): *.template.env -> *.env (backwards compatible)
# E2E usage:                -o .e2e.env to avoid clobbering local *.env files

set -eu

OUTPUT_NAME=".env"

usage() {
  echo "Usage: $(basename "$0") [-o OUTPUT_NAME]"
  echo ""
  echo "Examples:"
  echo "  $(basename "$0")              # generates .env files"
  echo "  $(basename "$0") -o .e2e.env  # generates .e2e.env files"
}

while [ $# -gt 0 ]; do
  case "$1" in
    -o|--output)
      if [ -z "${2:-}" ]; then
        echo "Error: $1 requires a value (e.g. -o .e2e.env)" >&2
        exit 1
      fi
      OUTPUT_NAME="$2"
      shift 2
      ;;
    -o=*|--output=*)
      OUTPUT_NAME="${1#*=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# shellcheck disable=SC2016
find . -type f -name "*.template.env" -exec sh -c '
  output_name="$1"
  template="$2"
  out="${template%.template.env}${output_name}"
  cp "$template" "$out"
' _ "$OUTPUT_NAME" {} \;
