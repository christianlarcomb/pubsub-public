import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'

export default defineConfig(({ mode }) => {
  const rawEnv = loadEnv(mode, process.cwd(), '')
  const appEnv = Object.fromEntries(
    Object.entries(rawEnv).filter(([key]) => key.startsWith('REACT_APP_'))
  )

  if (!appEnv.NODE_ENV) {
    appEnv.NODE_ENV = mode
  }

  return {
    plugins: [svgr(), react()],
    envPrefix: ['VITE_', 'REACT_APP_'],
    publicDir: 'public',
    define: {
      'process.env': JSON.stringify(appEnv)
    },
    esbuild: {
      loader: 'jsx',
      include: /src\/.*\.[jt]sx?$/,
      exclude: []
    },
    optimizeDeps: {
      esbuildOptions: {
        loader: {
          '.js': 'jsx'
        }
      }
    },
    server: {
      host: '0.0.0.0',
      port: 3000
    },
    preview: {
      host: '0.0.0.0',
      port: 3000
    },
    build: {
      outDir: 'build',
      emptyOutDir: true
    }
  }
})
