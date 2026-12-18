#!/usr/bin/env bash
# La receta «fotos» de las manos (manos.py fotos <vídeo> --at 1.2,8,15.5): fotogramas sueltos de la escena pintados con la
# tarjeta de la máquina alquilada. Vuelve /trabajo/salida con una imagen por instante.
set -uo pipefail
S=/trabajo/salida
mkdir -p "$S"
HF="hyperframes@${HF_VERSION:-0.8.61}"
bash /trabajo/kit/preparar.sh > "$S/preparar.log" 2>&1 || echo "preparar.sh salió con $?" >> "$S/preparar.log"
cd /trabajo/video || exit 2
[ -f version-hyperframes.txt ] && HF="hyperframes@$(tr -d ' \r\n' < version-hyperframes.txt)"
[ -f package.json ] && { npm install --no-audit --no-fund > "$S/npm.log" 2>&1 || { echo "npm install falló"; tail -20 "$S/npm.log"; exit 3; }; }
# (la máquina que ya falló una vez no lo vuelve a intentar: guardada para el trabajo siguiente, perdía 90 s cada vez)
SIN_NAVEGADOR=/root/.fabrica-sin-navegador
if [ -f "$SIN_NAVEGADOR" ] || ! timeout 60 npx --yes "$HF" browser ensure > "$S/navegador.log" 2>&1; then
  touch "$SIN_NAVEGADOR"
  export HYPERFRAMES_BROWSER_PATH="$(command -v google-chrome-stable)"
fi
npx --yes "$HF" snapshot . --at "${HF_AT}" > "$S/snapshot.log" 2>&1 || { echo "las fotos fallaron"; tail -30 "$S/snapshot.log"; exit 5; }
# snapshot deja sus imágenes en una carpeta del proyecto: lo nuevo, a la salida
find . -newer "$S/preparar.log" \( -name '*.png' -o -name '*.jpg' \) -not -path './node_modules/*' -exec cp {} "$S/" \;
ls -la "$S"
