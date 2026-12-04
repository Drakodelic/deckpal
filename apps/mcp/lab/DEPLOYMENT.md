# Competitive Lab deployment
Standalone read-only MCP, using audited card frames. No database required.
Build from repository root using apps/mcp/lab/Dockerfile.
Railway: select the competitive-lab/meowscarada branch, set RAILWAY_DOCKERFILE_PATH=apps/mcp/lab/Dockerfile, configure /health as the healthcheck. Set LAB_ACCESS_TOKEN to a new random secret of at least 32 bytes in the service's secret variables. Set LAB_ALLOWED_HOSTS to the exact assigned HTTPS hostname (no scheme, path or wildcard). PORT is supplied by Railway; LAB_BIND_HOST is 0.0.0.0 in the image.
Do not publish a public domain until the token is configured. Never embed credentials in the repository, URL or logs. The MCP endpoint currently expects Authorization: Bearer <token>; ChatGPT custom-plugin support for this particular authentication mode must be verified before connecting, or use a supported OAuth provider / secure tunnel. Do not disable authentication for a public endpoint.
The dated meta snapshot excludes unsupported opponents from simulations. Deck legality must be checked separately.
Source: this AGPL-3.0 fork; retain license and source link when serving the modified program.
