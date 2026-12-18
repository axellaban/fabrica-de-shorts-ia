#!/usr/bin/env bash
# preparar.sh: lo que una máquina alquilada (Ubuntu 22.04 o 24.04, root, contenedor con NVIDIA) necesita para renderizar un
# short: Chrome, Node 24, ffmpeg y la parte de gráficos de la tarjeta. Sale del de la fábrica de Reels del dueño
# (taller/linux/preparar.sh), sin las tipografías de Microsoft: aquí la tipografía viaja dentro del vídeo.
set -uo pipefail
export DEBIAN_FRONTEND=noninteractive
log() { echo "[preparar $(date -u +%T)] $*"; }
[ "$(id -u)" = 0 ] || { echo "[preparar] como root"; exit 2; }
# una máquina guardada de un trabajo anterior ya lo tiene todo
LISTA=/root/.fabrica-preparada
if [ -f "$LISTA" ] && command -v google-chrome-stable >/dev/null && command -v ffmpeg >/dev/null \
   && node --version 2>/dev/null | grep '^v24' >/dev/null; then
  log "ya preparada (por un trabajo anterior en esta máquina)"
  exit 0
fi

log "paquetes del sistema"
apt-get update -y >/dev/null
apt-get install -y --no-install-recommends ca-certificates curl gnupg xz-utils unzip python3 ffmpeg time procps pciutils \
  fontconfig fonts-liberation fonts-dejavu-core fonts-noto-color-emoji \
  libvulkan1 vulkan-tools libegl1 libgl1 libgles2 libglvnd0 libgbm1 >/dev/null || log "⚠ algún paquete no se instaló"

# la tarjeta: en un contenedor el driver es del anfitrión, y su parte de gráficos solo entra si la máquina se creó con
# NVIDIA_DRIVER_CAPABILITIES=all; sin ella Chrome cae a software y no dice nada
if nvidia-smi >/dev/null 2>&1; then
  if ! ldconfig -p | grep 'libEGL_nvidia' >/dev/null; then
    log "⚠ falta libEGL_nvidia: la máquina se creó sin la parte de gráficos del driver"
  else
    hay() { local f; for f in "$@"; do [ -e "$f" ] && return 0; done; return 1; }
    if ! hay /usr/share/glvnd/egl_vendor.d/*nvidia*.json /etc/glvnd/egl_vendor.d/*nvidia*.json; then
      mkdir -p /usr/share/glvnd/egl_vendor.d && echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json \
        && log "escrito el fichero de EGL de la NVIDIA (no venía)" || log "⚠ no se pudo escribir el fichero de EGL"
    fi
    if ! hay /usr/share/vulkan/icd.d/*nvidia*.json /etc/vulkan/icd.d/*nvidia*.json; then
      mkdir -p /etc/vulkan/icd.d && echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libGLX_nvidia.so.0","api_version":"1.3.204"}}' > /etc/vulkan/icd.d/nvidia_icd.json \
        && log "escrito el fichero de Vulkan de la NVIDIA (no venía)" || log "⚠ no se pudo escribir el fichero de Vulkan"
    fi
  fi
else
  log "⚠ aquí no hay ninguna NVIDIA a la vista (nvidia-smi no contesta)"
fi

if ! node --version 2>/dev/null | grep '^v24' >/dev/null; then
  log "Node 24"
  f="$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | awk '/linux-x64\.tar\.xz$/ {print $2}')"
  curl -fsSLo /tmp/node.tar.xz "https://nodejs.org/dist/latest-v24.x/$f" && tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1 && rm -f /tmp/node.tar.xz
fi

if ! command -v google-chrome-stable >/dev/null; then
  log "Google Chrome"
  curl -fsSLo /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y /tmp/chrome.deb >/dev/null; rm -f /tmp/chrome.deb
fi

# Ubuntu 24.04 prohíbe el sandbox del navegador a los programas de fuera de sus paquetes (el Chrome que baja un renderizador)
sysctl -w kernel.apparmor_restrict_unprivileged_userns=0 >/dev/null 2>&1 || true

log "LO QUE HAY"
log "  tarjeta:  $(nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader 2>/dev/null || echo 'NINGUNA')"
log "  cpu/mem:  $(nproc) hilos, $(free -g | awk '/^Mem/ {print $2}') GB"
log "  node:     $(node --version 2>/dev/null)"
log "  chrome:   $(google-chrome-stable --version 2>/dev/null)"
log "  ffmpeg:   $(ffmpeg -version 2>/dev/null | head -1 | cut -c1-40)"
if command -v google-chrome-stable >/dev/null && command -v ffmpeg >/dev/null && node --version 2>/dev/null | grep '^v24' >/dev/null; then
  touch "$LISTA"
fi
