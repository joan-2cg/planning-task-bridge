# Base stage for dependencies
FROM node:20-alpine as base
WORKDIR /app
COPY package*.json ./
RUN npm install

# Development stage (Default command in compose overrides this)
FROM base as development
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host"]

# Build stage
FROM base as build-stage
COPY . .
RUN npm run build

# Production stage
FROM nginx:stable-alpine as production-stage
COPY --from=build-stage /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
