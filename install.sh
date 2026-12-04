#!/usr/bin/env bash
# Instala o actualiza GymQuest en un contenedor LXC Debian/Ubuntu (ejecutar como root).
# Los datos (/var/lib/gymquest) no se tocan al actualizar.
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)"

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo ">> Instalando Node.js"
  apt-get update
  apt-get install -y nodejs
fi
echo ">> Node $(node -v)"

id gymquest >/dev/null 2>&1 || useradd --system --home /var/lib/gymquest --shell /usr/sbin/nologin gymquest
mkdir -p /opt/gymquest /var/lib/gymquest
rm -rf /opt/gymquest/server /opt/gymquest/public
cp -r "$SRC/server" "$SRC/public" "$SRC/package.json" /opt/gymquest/
chown -R gymquest:gymquest /var/lib/gymquest

cp "$SRC/gymquest.service" /etc/systemd/system/gymquest.service
systemctl daemon-reload
systemctl enable gymquest >/dev/null
systemctl restart gymquest
sleep 1
systemctl --no-pager status gymquest | head -5
echo
echo ">> Listo: http://$(hostname -I | awk '{print $1}'):3000"
