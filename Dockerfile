# The Node version is pinned here and in .nvmrc. Change them together.
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
# The app does not resize images. Without sharp the image carries no libvips,
# which is LGPL.
RUN rm -rf .next/standalone/node_modules/sharp .next/standalone/node_modules/@img

FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runner
LABEL org.opencontainers.image.title="Quiddler ScoreSheet" \
      org.opencontainers.image.description="Quiddler is a trademark of Cannei, LLC. This is an unofficial score keeping tool and is not affiliated with or endorsed by the publisher." \
      org.opencontainers.image.source="https://github.com/Luwalekeah/Quiddler-ScoreSheet" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 HOME=/tmp
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# License texts for the base image, and a list of what is in this build of it.
COPY licenses ./licenses
RUN awk -F: '$1=="P"{p=$2} $1=="V"{v=$2} $1=="L"{l=$2} $1=="U"{u=substr($0,3)} \
      $1=="" && p!=""{print p " " v " | " l " | " u; p=v=l=u=""} \
      END{if (p!="") print p " " v " | " l " | " u}' \
      /lib/apk/db/installed > licenses/alpine-packages.txt \
    && test -s licenses/alpine-packages.txt
# Next writes its cache here. The cluster runs with a read only root file system
# and mounts a volume over this path.
RUN mkdir -p .next/cache && chown 10001:10001 .next/cache
USER 10001:10001
EXPOSE 3000
CMD ["node", "server.js"]
