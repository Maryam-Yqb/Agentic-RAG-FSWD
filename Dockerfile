# One image: NestJS serves the API and the built React app.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM node:22-slim
# CPU only: skip the GPU libraries the model runtime would otherwise download
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --no-audit --no-fund
COPY server/tsconfig*.json ./
COPY server/src ./src
RUN npm run build && npm prune --omit=dev
# download the embedding model now, so the first upload doesn't wait for it
RUN node -e "require('@huggingface/transformers').pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{dtype:'fp32'})"
COPY server/sample-data ./sample-data
COPY --from=web /web/dist ./public
ENV NODE_ENV=production
# apply migrations, create the accounts if missing, then start
CMD ["sh", "-c", "npx typeorm migration:run -d dist/database/data-source.js && node dist/database/seed.js && node dist/main.js"]
