FROM node:18-alpine
WORKDIR /app
COPY package.json .
RUN npm install
COPY server.js .
EXPOSE 8080
EXPOSE 25345
CMD ["node", "server.js"]
