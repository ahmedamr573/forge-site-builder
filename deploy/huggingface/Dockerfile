# Hugging Face Spaces (free, no card). Create a Docker Space and add this as its only file: "Dockerfile".
# Add your settings as Space secrets: ADMIN_PASSWORD, SESSION_SECRET, FORGE_GITHUB_TOKEN, AI_PROVIDER, GEMINI_API_KEY
FROM node:22-alpine
RUN apk add --no-cache git
WORKDIR /app
# Download Forge from your private GitHub repo using the FORGE_GITHUB_TOKEN secret
RUN --mount=type=secret,id=FORGE_GITHUB_TOKEN,mode=0444,required=true \
    git clone --depth 1 "https://x-access-token:$(cat /run/secrets/FORGE_GITHUB_TOKEN)@github.com/ahmedamr573/forge-site-builder.git" . \
    && rm -rf .git
RUN npm ci --omit=dev
ENV NODE_ENV=production PORT=7860 DATA_DIR=/tmp/forge-data
EXPOSE 7860
CMD ["node", "server.js"]
