#!/bin/sh
set -eu

icon() {
  size=$1
  inset=$2
  portrait=$((size - 2 * inset))
  rsvg-convert --background-color '#e2e7fa' \
    --page-width "$size" --page-height "$size" --left "$inset" --top "$inset" \
    --width "$portrait" --height "$portrait" web/round/roswitha.svg \
    --output "web/public/assets/roswitha-${3:-$size}.png"
}

icon 180 22
icon 192 24
icon 512 64
# Keep the feather inside the maskable icon's central 80% diameter circle.
icon 512 102 maskable
