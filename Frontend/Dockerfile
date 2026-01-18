# Build  with Vite 
    FROM node:20-alpine AS build
    WORKDIR /app
    
    COPY package*.json ./
    RUN npm ci
    
    COPY . .

    # In CI (prod), set VITE_API_URL before this step:
    #   export VITE_API_URL=https://api.your-domain.tld
    
    RUN npm run build
    
    # Serve static files with Nginx 
    FROM nginx:alpine
    
    # Optional: custom SPA routing (fallback to index.html)
    # COPY nginx.conf /etc/nginx/conf.d/default.conf
    
    COPY --from=build /app/dist /usr/share/nginx/html
    EXPOSE 80
    CMD ["nginx","-g","daemon off;"]
    