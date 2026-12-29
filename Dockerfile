FROM node:22-bookworm-slim
# LibreOffice und Poppler zeigen Word, Excel, PowerPoint und PDF im Original. Carlito/Caladea ersetzen Calibri/Cambria.
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-writer-nogui libreoffice-calc-nogui libreoffice-impress-nogui poppler-utils fonts-liberation fonts-dejavu-core fonts-crosextra-carlito fonts-crosextra-caladea && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY lib ./lib
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data PORT=8080 NODE_ENV=production
USER node
EXPOSE 8080 8081
CMD ["node","server.js"]
