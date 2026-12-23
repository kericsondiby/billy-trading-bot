# MetaTrader 5 sous Wine + bureau noVNC, construit ici, sans le dépôt gmag11.
# Reprend gmag11/MetaTrader5-Docker v2.3 (révision 2a3fe40, 2025-12-20) avec le pont RPyC de Billy (/fix) et un start.sh revu.
# Base et Wine figés (base ls121, Wine 10.0) pour des reconstructions identiques.
FROM ghcr.io/linuxserver/baseimage-kasmvnc:debianbookworm-876361b9-ls121@sha256:c6129530811450448ab760064b27e111fb3351fc3222af652f605a48eb518ed7

ENV TITLE=Metatrader5 \
    WINEPREFIX=/config/.wine \
    WINEDEBUG=-all

# WineHQ « stable » est passé en 11.0 : sans version figée, une reconstruction changerait de Wine.
ARG WINE_VERSION=10.0.0.0~bookworm-1
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pip python3-venv wget curl gnupg2 software-properties-common ca-certificates \
    && mkdir -pm755 /etc/apt/keyrings \
    && wget -O /etc/apt/keyrings/winehq-archive.key https://dl.winehq.org/wine-builds/winehq.key \
    && wget -NP /etc/apt/sources.list.d/ https://dl.winehq.org/wine-builds/debian/dists/bookworm/winehq-bookworm.sources \
    && dpkg --add-architecture i386 \
    && apt-get update \
    && apt-get install --install-recommends -y winehq-stable=$WINE_VERSION wine-stable=$WINE_VERSION \
       wine-stable-amd64=$WINE_VERSION wine-stable-i386:i386=$WINE_VERSION \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* /etc/apt/keyrings/winehq-archive.key

COPY defaults/ /defaults/
COPY Metatrader/ /Metatrader/
COPY fix/ /fix/
RUN chmod +x /Metatrader/start.sh

EXPOSE 3000 8001
VOLUME /config
