FROM node:24-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY backend/*.js ./
COPY mobile/src/route.js mobile/src/*.json /app/mobile/src/
COPY mobile/dist/ /app/mobile/dist/
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production
ENV PORT=5000
ENV BUSLINE_DATA_DIR=/data
ENV HOST=0.0.0.0
USER node
EXPOSE 5000
CMD ["node", "server.js"]
