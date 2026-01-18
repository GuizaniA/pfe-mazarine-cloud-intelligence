# Build stage: install dependencies and generate Prisma client 
    FROM node:20-alpine AS build
    WORKDIR /app

    COPY package*.json ./
    RUN npm ci

    COPY . .

    RUN npx prisma generate
    
    # Runtime stage
    FROM node:20-alpine
    WORKDIR /app
    ENV NODE_ENV=production
    
    # Install only production dependencies 
    COPY --from=build /app/package*.json ./
    RUN npm ci --omit=dev
    
    # Copy code files and generated Prisma client
    COPY --from=build /app ./
    
   
    EXPOSE 9090
    
    # Start the API
    CMD ["node", "index.js"]
    