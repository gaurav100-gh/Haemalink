import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export function resolveProxyTargets(env = process.env) {
  return {
    agentTarget: env.VITE_AGENT_PROXY_TARGET || 'http://127.0.0.1:8082',
    apiTarget: env.VITE_API_PROXY_TARGET || 'http://localhost:8085',
  };
}

const { agentTarget, apiTarget } = resolveProxyTargets();

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/agent': {
        target: agentTarget,
        changeOrigin: true,
      },
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
