#!/bin/sh
# Crée .env à partir de .env.example en tirant au sort les secrets vides. Ne touche jamais un .env existant.
set -eu
cd "$(dirname "$0")/.."
[ -e .env ] && { echo ".env existe déjà : rien n'est modifié."; exit 0; }
rnd() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
fernet=$(openssl rand -base64 32 | tr '+/' '-_')
admin=$(rnd 20)
sed -e "s|^ADMIN_PASSWORD=|ADMIN_PASSWORD=$admin|" \
    -e "s|^SECRET_KEY=|SECRET_KEY=$(rnd 64)|" \
    -e "s|^BILLY_VAULT_KEY=|BILLY_VAULT_KEY=$fernet|" \
    -e "s|^VNC_PASSWORD=|VNC_PASSWORD=$(rnd 20)|" \
    -e "s|^PUID=.*|PUID=$(id -u)|" -e "s|^PGID=.*|PGID=$(id -g)|" \
    .env.example > .env
chmod 600 .env
mkdir -p data/mt5
echo ".env créé (chmod 600). Mot de passe de la console : $admin"
echo "Mot de passe VNC : grep VNC_PASSWORD .env"
