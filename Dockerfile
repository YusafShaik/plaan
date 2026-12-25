# syntax=docker/dockerfile:1

FROM node:24-alpine AS builder
WORKDIR /app

ARG VITE_LEGAL_BUSINESS_NAME=""
ARG VITE_LEGAL_ADDRESS=""
ARG VITE_PRIVACY_EMAIL=""
ARG VITE_TERMS_URL=""

ENV VITE_LEGAL_BUSINESS_NAME=${VITE_LEGAL_BUSINESS_NAME} \
    VITE_LEGAL_ADDRESS=${VITE_LEGAL_ADDRESS} \
    VITE_PRIVACY_EMAIL=${VITE_PRIVACY_EMAIL} \
    VITE_TERMS_URL=${VITE_TERMS_URL}

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund

COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginx:1.27-alpine AS runtime

COPY deploy/nginx-frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1
