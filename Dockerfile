# syntax=docker/dockerfile:1
FROM golang:1.26.12-alpine AS gobuild
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download && go mod verify
COPY backend/cmd cmd
COPY backend/internal internal
RUN CGO_ENABLED=0 go build -trimpath -o /server ./cmd/server && CGO_ENABLED=0 go build -trimpath -o /passwd ./cmd/passwd

FROM scratch AS api
COPY --from=gobuild /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=gobuild /server /passwd /
USER 65532:65532
ENTRYPOINT ["/server"]

FROM node:24-bookworm-slim AS webbuild
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG PHARMACY_API=http://api:8097
ENV NEXT_TELEMETRY_DISABLED=1 PHARMACY_API=$PHARMACY_API
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PHARMACY_API=http://api:8097
COPY --from=webbuild /app/.next ./.next
COPY --from=webbuild /app/public ./public
COPY --from=webbuild /app/node_modules ./node_modules
COPY --from=webbuild /app/package.json /app/next.config.ts ./
USER node
CMD ["node","node_modules/next/dist/bin/next","start","--hostname","0.0.0.0"]
