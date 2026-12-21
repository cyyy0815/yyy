# 通用自托管镜像：不依赖 Vercel，可部署到任意支持 Docker 的服务器 / 平台。
# 构建示例：
#   docker build --build-arg BUILD_SHA=$(git rev-parse --short HEAD) \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://resume.example.com -t resume-workshop .
# 运行示例：
#   docker run -d -p 3000:3000 -e DEEPSEEK_API_KEY=sk-xxx resume-workshop

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG BUILD_SHA=dev
ARG NEXT_PUBLIC_SITE_URL=
ENV BUILD_SHA=$BUILD_SHA
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
