import fs from "fs/promises"
import { xdgData, xdgCache } from "xdg-basedir"
import path from "path"

const app = "synapse"

const data = path.join(xdgData!, app)
const cache = path.join(xdgCache!, app)

export namespace Global {
  export const Path = {
    data,
    bin: path.join(data, "bin"),
    log: path.join(data, "log"),
    cache,
  } as const
}

await Promise.all([
  fs.mkdir(Global.Path.data, { recursive: true }),
  fs.mkdir(Global.Path.log, { recursive: true }),
])

const CACHE_VERSION = "1"

const version = await Bun.file(path.join(Global.Path.cache, "version"))
  .text()
  .catch(() => "0")

if (version !== CACHE_VERSION) {
  try {
    const contents = await fs.readdir(Global.Path.cache)
    await Promise.all(
      contents.map((item) => fs.rm(path.join(Global.Path.cache, item), { recursive: true, force: true })),
    )
  } catch {
    // Ignore errors when cleaning cache directory
  }
  await Bun.file(path.join(Global.Path.cache, "version")).write(CACHE_VERSION)
}