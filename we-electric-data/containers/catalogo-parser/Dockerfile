ARG BASE_IMAGE
FROM ${BASE_IMAGE}
WORKDIR /app
COPY --chown=65534:65534 package.json worker.mjs workbook.js pdfWorker.mjs pdf.js pdfSchema.js /app/
COPY --chown=65534:65534 xlsx /app/node_modules/xlsx
COPY --chown=65534:65534 pdfjs-dist /app/node_modules/pdfjs-dist
USER 65534:65534
ENTRYPOINT ["node", "--max-old-space-size=384", "/app/worker.mjs"]
