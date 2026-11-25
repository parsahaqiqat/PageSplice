#!/usr/bin/env bash
# Rebuilds the whole PageSplice kit. A few minutes, most of it rendering and video.
# Needs Python 3.12+ (fontTools, uharfbuzz, shapely, Pillow), Node, Chrome, ffmpeg, and Playwright
# (from KS_PLAYWRIGHT_FROM, a package.json whose node_modules has it).
set -euo pipefail
cd "$(dirname "$0")"

python logo_files.py              # outlined logo masters, app-icon sources
node render.mjs jobs/logo.json
python app_icons.py               # .icns, .ico, Linux, the Tauri set, favicons
python icons.py                   # 87 icons, the ps- sprite and the app's cb- drop-in
node shot.mjs ../icons/overview.html ../icons/overview.png 1100 2
python tokens.py                  # DTCG for Specimen, tokens.css/json drop-ins, contrast.txt
python verify_tokens.py           # the renderer's values must be unchanged
python screens.py                 # 21 screens
node capture.mjs build/jobs/screens.json
python motion.py                  # join, punch, loader, the paste moment
node frames.mjs build/jobs/motion.json
python art.py                     # print sample, installers, GitHub, terminal
node capture.mjs build/jobs/art.json
python art.py pack                # BMPs and the print PDF
python kit.py                     # manifests for screens, CSS, fonts
python guide.py                   # guideline pages
python dropin.py                  # copies the drop-ins into ../../repo (the product clone) and refreshes its manifests
echo "Built. Load it with: node load.mjs (or --check first)"
