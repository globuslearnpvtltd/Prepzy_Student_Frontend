# syntax=docker/dockerfile:1.7
# Prepzy student app (and the parents, schools, partners portals): one image for every environment (port 3000).
#
# The image holds the code and its packages, but NO settings and no finished build. NEXT_PUBLIC_* values are written
# into the browser code by `next build`, so the container builds on its first start, with the env file of the
# server it runs on (mounted at apps/student-web/.env.production, see docker-compose.yml), keeps the result in a volume,
# and reuses it on every restart while the image and the env file stay the same. See DOCKER.md and docker/start.sh.
#
#   docker buildx build --builder prepzy --platform linux/amd64 -t globuslearnindia/prepzy-student-web:<commit> --push .

ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 APP_DIR=apps/student-web
WORKDIR /repo
RUN chown node:node /repo
USER node
# Dependencies first (cached until a package file changes). Dev packages too: the container runs `next build`.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/student-web/package.json apps/student-web/
COPY --chown=node:node packages/design-system/package.json packages/design-system/
RUN npm ci --include=dev --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node . .
# Design tokens (no settings needed); a fresh id per image, so a new image always builds again.
RUN npm run tokens \
 && mkdir -p apps/student-web/.builds \
 && cat /proc/sys/kernel/random/uuid > .image-build-id \
 && ! find . -name '.env*' -not -name '.env.example' -not -path './node_modules/*' | grep -q .
EXPOSE 3000
# Long start period: the first start of a new image or new settings builds the app (3-6 minutes).
HEALTHCHECK --interval=30s --timeout=5s --start-period=15m --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/login',{redirect:'manual'}).then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["sh", "/repo/docker/start.sh"]
CMD ["serve"]
