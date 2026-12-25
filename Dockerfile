# Node 24 runs TypeScript by itself (it strips the types), so there is no build step
# and nothing to install: the image is Node plus our sources.
# The tests and the stand-in model are in the image too, so `docker compose run --rm app npm test`
# works on a machine that has only Docker.
FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json tsconfig.json ./
COPY --chown=node:node fixtures ./fixtures
COPY --chown=node:node stub-model ./stub-model
COPY --chown=node:node src ./src
COPY --chown=node:node test ./test
COPY --chown=node:node demo ./demo
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "src/main.ts"]
