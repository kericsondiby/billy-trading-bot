# Billy — interface React compilée, puis servie avec l'API par un seul
# processus Python (un seul worker : le moteur de trading tourne dans un thread unique).
FROM node:20-slim AS front
WORKDIR /front
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY billy/ billy/
COPY research/backtest.py research/backtest.py
COPY docs/ docs/
COPY --from=front /front/dist frontend/dist
ENV PYTHONPATH=/app/research:/app PYTHONUNBUFFERED=1 BILLY_DB=/app/var/billy.db
RUN useradd -u 10002 -m billy && mkdir -p /app/var && chown billy /app/var
USER billy
EXPOSE 8000
# --proxy-headers : l'IP réelle du visiteur (transmise par le reverse proxy, si vous en mettez un) sert au verrouillage des connexions
CMD ["uvicorn", "billy.web:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-access-log", "--proxy-headers", "--forwarded-allow-ips", "*"]
