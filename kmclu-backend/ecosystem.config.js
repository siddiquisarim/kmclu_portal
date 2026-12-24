module.exports = {
  apps: [
    {
      name: "kmclu-backend",
      script: "dist/server.js",
      cwd: __dirname,
      instances: 2, // cluster mode — requires REDIS_URL set so rate limiting/state is shared
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
      },
      max_memory_restart: "300M",
      autorestart: true,
      restart_delay: 2000,
      max_restarts: 10,
      out_file: "/var/log/kmclu-backend/out.log",
      error_file: "/var/log/kmclu-backend/error.log",
      time: true,
    },
    {
      // Frontend (TanStack Start, Node server). Build first:
      //   cd ../kmclu-degree-pass-main && npm ci && npm run build
      // Nginx sends "/" to 127.0.0.1:3000 and "/api/" to the backend.
      name: "kmclu-frontend",
      script: ".output/server/index.mjs",
      cwd: require("node:path").join(__dirname, "../kmclu-degree-pass-main"),
      instances: 1,
      env: {
        NODE_ENV: "production",
        PORT: "3000",
        HOST: "127.0.0.1",
      },
      max_memory_restart: "300M",
      autorestart: true,
      out_file: "/var/log/kmclu-frontend/out.log",
      error_file: "/var/log/kmclu-frontend/error.log",
      time: true,
    },
  ],
};
