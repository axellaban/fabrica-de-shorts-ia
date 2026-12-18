#!/usr/bin/env bash
# La receta «render» de las manos (manos.py render <vídeo>), en la máquina alquilada y como root: la escena de /trabajo/video
# renderizada con HyperFrames usando la tarjeta, después de su puerta (hyperframes check). Vuelve /trabajo/salida: render.mp4
# y los registros. El sonido no viaja: la mezcla y el máster se hacen en el cerebro (mezcla.py).
#   HF_WORKERS  cuántos Chrome a la vez (0: los que caben)     HF_PREVIA=1  una previa rápida (calidad de borrador)
# Sale con 4 si la escena no pasa la puerta (es del vídeo, no de la máquina: la máquina se guarda) y con 5 si el render muere.
set -uo pipefail
S=/trabajo/salida
mkdir -p "$S"
HF="hyperframes@${HF_VERSION:-0.8.61}"
T0=$(date +%s)
export NODE_OPTIONS="--max-old-space-size=${HF_HEAP_MB:-8192}"
paso() { echo "$1 $(( $(date +%s) - T0 ))s" >> "$S/tiempos.txt"; T0=$(date +%s); }
bash /trabajo/kit/preparar.sh > "$S/preparar.log" 2>&1 || echo "preparar.sh salió con $?" >> "$S/preparar.log"
paso preparar
cd /trabajo/video || exit 2
[ -f version-hyperframes.txt ] && HF="hyperframes@$(tr -d ' \r\n' < version-hyperframes.txt)"
if [ -f package.json ]; then
  npm install --no-audit --no-fund > "$S/npm.log" 2>&1 || { echo "npm install falló"; tail -20 "$S/npm.log"; exit 3; }
  paso npm
fi
# el navegador: el que HyperFrames fija (sale igual en todas las máquinas); si esta máquina no puede bajarlo (el 19-11-2026 una
# de Noruega recibía un 403 de Google), el Chrome del sistema que puso preparar.sh
# (la máquina que ya falló una vez no lo vuelve a intentar: guardada para el trabajo siguiente, perdía 90 s cada vez)
SIN_NAVEGADOR=/root/.fabrica-sin-navegador
if [ -f "$SIN_NAVEGADOR" ] || ! timeout 60 npx --yes "$HF" browser ensure > "$S/navegador.log" 2>&1; then
  touch "$SIN_NAVEGADOR"
  export HYPERFRAMES_BROWSER_PATH="$(command -v google-chrome-stable)"
  echo "navegador: el Chrome del sistema ($HYPERFRAMES_BROWSER_PATH); el fijado no se pudo bajar" >> "$S/navegador.log"
  echo "navegador del sistema (el fijado no bajó)" >> "$S/tiempos.txt"
fi
paso navegador
npx --yes "$HF" check . > "$S/check.log" 2>&1 || { echo "hyperframes check no pasa: no se renderiza"; tail -40 "$S/check.log"; exit 4; }
paso check
# los workers, de la máquina que tocó: uno por cada 3 hilos y cada 4 GB de memoria, de 2 a 8
CABEN=$(( ${MAQ_HILOS:-12} / 3 )); M=$(( ${MAQ_RAM_GB:-24} / 4 )); [ "$M" -lt "$CABEN" ] && CABEN=$M
[ "$CABEN" -gt 8 ] && CABEN=8; [ "$CABEN" -lt 2 ] && CABEN=2
W=${HF_WORKERS:-0}; { [ "$W" -le 0 ] || [ "$W" -gt "$CABEN" ]; } && W=$CABEN
CALIDAD=looks; [ "${HF_PREVIA:-0}" = 1 ] && CALIDAD=draft
# El render final, con 4 como mucho si nadie pide otra cosa: con 8 Chrome a calidad final, en una RTX 3060 Ti (8 GB), el vídeo
# de hackers salió con un plató en negro en 1 de cada 8 fotogramas (uno de los ocho no cargaba su textura más grande) y tardó
# el triple (370 s frente a 120 s con 4). La previa, a calidad de borrador, va bien con 8 (20-11-2026).
[ "$CALIDAD" = looks ] && [ "${HF_WORKERS:-0}" -le 0 ] && [ "$W" -gt 4 ] && W=4
echo "workers $W (caben $CABEN: ${MAQ_HILOS:-?} hilos, ${MAQ_RAM_GB:-?} GB) · calidad $CALIDAD" >> "$S/tiempos.txt"
renderiza() {
  /usr/bin/time -v -o "$S/render.time" npx --yes "$HF" render . --quality "$CALIDAD" --fps 30 --workers "$W" --browser-gpu \
    -o "$S/render.mp4" > "$S/render.log" 2>&1
}
if ! renderiza; then
  if grep -q "of expected [0-9]* frames" "$S/render.log"; then
    echo "reintento: $(grep -o 'captured [0-9]* of expected [0-9]* frames' "$S/render.log" | head -1)" >> "$S/tiempos.txt"
    cp "$S/render.log" "$S/render-1.log"
    renderiza || { echo "el render falló dos veces"; tail -40 "$S/render.log"; exit 5; }
  else
    echo "el render falló"; tail -40 "$S/render.log"; exit 5
  fi
fi
paso render
# la segunda línea del resumen dice si capturó con la tarjeta o por software: se guarda a la vista
grep -i -E "gpu|beginframe|screenshot" "$S/render.log" | tail -3 >> "$S/tiempos.txt" || true
grep -E "Maximum resident|Elapsed" "$S/render.time" || true
ls -la "$S/render.mp4"
