#!/usr/bin/env bash
# Copies item photos into an OLX listing folder as 01.jpg, 02.jpg, ...
# Converts HEIC/PNG/WEBP to JPEG and limits the long edge to MAX_EDGE_PX (macOS `sips`).
# Usage: prepare_photos.sh <out_dir> <photo_or_dir> [photo_or_dir ...]
# Order follows the arguments; files inside a directory are taken alphabetically.
set -euo pipefail

readonly MAX_EDGE_PX=1600
readonly MAX_PHOTOS=8   # OLX free listing photo limit

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <out_dir> <photo_or_dir> [photo_or_dir ...]" >&2
  exit 1
fi
command -v sips >/dev/null || { echo "Error: sips not found (macOS only)" >&2; exit 1; }

out_dir="$1"; shift
mkdir -p "$out_dir"

sources=()
for arg in "$@"; do
  if [[ -d "$arg" ]]; then
    while IFS= read -r -d '' f; do sources+=("$f"); done < <(
      find "$arg" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' -o -iname '*.heic' -o -iname '*.webp' \) -print0 | sort -z)
  elif [[ -f "$arg" ]]; then
    sources+=("$arg")
  else
    echo "Error: not found: $arg" >&2
    exit 1
  fi
done

if [[ ${#sources[@]} -eq 0 ]]; then
  echo "Error: no photos found (jpg, jpeg, png, heic, webp)" >&2
  exit 1
fi
if [[ ${#sources[@]} -gt $MAX_PHOTOS ]]; then
  echo "Warning: ${#sources[@]} photos given, OLX takes $MAX_PHOTOS — using the first $MAX_PHOTOS" >&2
fi

index=0
for src in "${sources[@]:0:$MAX_PHOTOS}"; do
  index=$((index + 1))
  dest="$out_dir/$(printf '%02d' "$index").jpg"
  if ! sips -s format jpeg -s formatOptions 85 -Z "$MAX_EDGE_PX" "$src" --out "$dest" >/dev/null 2>&1; then
    echo "Error: could not convert $src" >&2
    exit 1
  fi
  echo "$dest  <-  $src"
done
