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
  ],
};
