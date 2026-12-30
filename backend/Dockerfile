FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    nodejs \
    chromium \
    fonts-noto-core \
    fonts-beng \
    ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV CHROME_BIN=/usr/bin/chromium \
    NODE_BIN=/usr/bin/node \
    FFMPEG_BIN=/usr/bin/ffmpeg \
    FFPROBE_BIN=/usr/bin/ffprobe \
    ANIFORGE_HOST=0.0.0.0 \
    ANIFORGE_PORT=8090

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir numpy

COPY backend/ ./backend/
COPY engine/ ./engine/
COPY web/ ./web/

EXPOSE 8090
VOLUME ["/app/data"]

CMD ["python", "backend/server.py"]
