# react-ui — static production build served by nginx.
# Local development normally uses `npm run dev` (port 5173); this Dockerfile
# is for a production-style static deployment of the built dashboard.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
# VITE_GATEWAY_URL is baked in at build time since this is a static SPA build.
ARG VITE_GATEWAY_URL=http://localhost:4000
ENV VITE_GATEWAY_URL=${VITE_GATEWAY_URL}
RUN npm run build

FROM nginx:1.27-alpine AS serve
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
