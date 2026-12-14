FROM node:22-bookworm-slim AS speech
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv curl ca-certificates && python3 -m venv /opt/piper && /opt/piper/bin/pip install --no-cache-dir piper-tts==1.3.0
RUN base=https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/low/en_US-lessac-low.onnx && curl -fsSL --retry 3 "$base" -o /opt/voice.onnx && curl -fsSL --retry 3 "$base.json" -o /opt/voice.onnx.json && echo 'f7d01dde371555732c4c314111ac79672b1a5ce2fc19266ab42178fd8df7f375  /opt/voice.onnx' | sha256sum -c -
FROM node:22-bookworm-slim AS build
WORKDIR /srv
COPY package*.json ./
COPY apps/api/package.json apps/api/
RUN npm ci
COPY apps/api/src apps/api/src
COPY apps/api/tsconfig.json apps/api/
RUN npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /srv
COPY --from=build /srv/node_modules node_modules
COPY --from=build /srv/apps/api/dist apps/api/dist
COPY apps/api/package.json apps/api/
COPY clients/web clients/web
RUN apt-get update && apt-get install -y --no-install-recommends python3 libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=speech /opt/ /opt/
ENV PATH="/opt/piper/bin:${PATH}" AUREX_PLAYBACK_MODEL=/opt/voice.onnx
USER node
RUN echo 'Hello, how can I help?' | piper --model /opt/voice.onnx --output_file /tmp/check.wav && test -s /tmp/check.wav && rm /tmp/check.wav
ENV HOST=0.0.0.0 PORT=4000
EXPOSE 4000
CMD ["node","apps/api/dist/server.js"]
