## ── Stage 1: install & build ──────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --registry https://registry.npmmirror.com --no-audit --no-fund
COPY . .
RUN npm run build

## ── Stage 2: vite preview server (port 4173) ─────────────────────
FROM node:20-alpine AS preview
WORKDIR /app
COPY --from=build /app /app
EXPOSE 4173
CMD ["npm", "run", "preview"]

## ── Stage 3: nginx static proxy (port 8080) ──────────────────────
FROM nginx:1.27-alpine AS proxy
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
