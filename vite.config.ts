import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import codeRunHandler from './api/code-run.ts'
import codeImportHandler from './api/code-import.ts'

const MAX_BODY_BYTES = 256 * 1024 // 256 KB guard for local dev/preview middleware

function createApiMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const urlPath = (req.url || '').split('?')[0]
    const handler =
      urlPath === '/api/code-run'
        ? codeRunHandler
        : urlPath === '/api/code-import'
        ? codeImportHandler
        : null
    if (!handler) {
      next()
      return
    }

    const chunks: Buffer[] = []
    let received = 0
    let aborted = false

    req.on('data', (chunk: Buffer) => {
      received += chunk.length
      if (received > MAX_BODY_BYTES) {
        aborted = true
        res.statusCode = 413
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Request payload too large.' }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      if (aborted) return
      const raw = Buffer.concat(chunks).toString('utf-8')
      let parsed: unknown = undefined
      if (raw.length > 0) {
        try {
          parsed = JSON.parse(raw)
        } catch {
          parsed = raw
        }
      }

      const wrappedRes = {
        status(code: number) {
          res.statusCode = code
          return wrappedRes
        },
        setHeader(name: string, value: string) {
          res.setHeader(name, value)
        },
        json(payload: unknown) {
          if (!res.headersSent) {
            res.setHeader('Content-Type', 'application/json')
          }
          res.end(JSON.stringify(payload))
        },
      }

      Promise.resolve(
        handler(
          {
            method: req.method,
            body: parsed,
            headers: req.headers,
          },
          wrappedRes
        )
      ).catch(() => {
        if (!res.headersSent) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Internal code runner error.' }))
        }
      })
    })
  }
}

function localCodeRunPlugin(): Plugin {
  return {
    name: 'genztv-local-code-run',
    configureServer(server) {
      server.middlewares.use(createApiMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createApiMiddleware())
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    localCodeRunPlugin(),
  ],
})
