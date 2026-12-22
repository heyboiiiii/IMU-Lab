import { readdir, readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const assetsDirectory = fileURLToPath(new URL('../dist/assets/', import.meta.url))
const entries = await readdir(assetsDirectory, { withFileTypes: true })

for (const entry of entries) {
  if (!entry.isFile() || !/\.(js|css)$/.test(entry.name)) continue
  const path = `${assetsDirectory}${entry.name}`
  const contents = await readFile(path)
  await writeFile(`${path}.gz`, gzipSync(contents, { level: 9 }))
}
