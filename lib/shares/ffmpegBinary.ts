import { constants as fsConstants } from 'fs'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'

/**
 * Resolves an ffmpeg executable that works on serverless hosts (Vercel has no system ffmpeg).
 *
 * Order: FFMPEG_PATH env → bundled @ffmpeg-installer binary → `ffmpeg` on PATH.
 * The bundled binary is copied to the temp dir and chmod'ed if it isn't executable
 * (e.g. when npm skipped the package's postinstall `chmod`; node_modules is read-only on Vercel).
 */
let resolved: Promise<string> | null = null

async function isExecutable(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, process.platform === 'win32' ? fsConstants.F_OK : fsConstants.X_OK)
    return true
  } catch {
    return false
  }
}

async function resolveBundled(): Promise<string | null> {
  try {
    // CJS module: depending on bundling, `path` is on the namespace or on `default`
    const mod = (await import('@ffmpeg-installer/ffmpeg')) as {
      path?: string
      default?: { path?: string }
    }
    const bundledPath = mod.path ?? mod.default?.path
    if (!bundledPath) return null

    if (await isExecutable(bundledPath)) return bundledPath

    const tmpCopy = path.join(os.tmpdir(), 'movbe-ffmpeg', path.basename(bundledPath))
    if (!(await isExecutable(tmpCopy))) {
      await fs.mkdir(path.dirname(tmpCopy), { recursive: true })
      await fs.copyFile(bundledPath, tmpCopy)
      await fs.chmod(tmpCopy, 0o755)
    }
    return tmpCopy
  } catch {
    return null
  }
}

export function getFfmpegPath(): Promise<string> {
  if (!resolved) {
    resolved = (async () => {
      if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
      return (await resolveBundled()) ?? 'ffmpeg'
    })()
  }
  return resolved
}
