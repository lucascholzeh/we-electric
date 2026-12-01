ARG BASE_IMAGE
FROM ${BASE_IMAGE}
WORKDIR /app
COPY --chown=65534:65534 package.json htmlWorker.mjs html.js htmlSchema.js /app/
COPY --chown=65534:65534 node_modules /app/node_modules
USER 65534:65534
ENTRYPOINT ["node", "--max-old-space-size=384", "--disallow-code-generation-from-strings", "/app/htmlWorker.mjs"]
