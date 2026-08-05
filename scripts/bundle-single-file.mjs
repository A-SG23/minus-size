/**
 * Inline the Vite build into one self-contained HTML fragment.
 *
 * Artifact hosting applies a strict CSP that blocks every external host, and
 * wraps the file in its own doctype/head/body, so the output here is body
 * content plus an inlined <style> and <script> and nothing else.
 *
 *   npm run build && node scripts/bundle-single-file.mjs [outPath]
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assets = join(root, 'dist', 'assets')

const pick = (ext) => {
  const found = readdirSync(assets).filter((f) => f.endsWith(ext))
  if (found.length !== 1) throw new Error(`expected exactly one ${ext} in dist/assets, found ${found.length}`)
  return readFileSync(join(assets, found[0]), 'utf8')
}

const css = pick('.css')
// A literal </script> inside a string in the bundle would close the tag early.
const js = pick('.js').replace(/<\/script/gi, '<\\/script')

const out = process.argv[2] ?? join(root, 'dist', 'minus-single.html')

writeFileSync(
  out,
  `<title>minus. — petite is a frame, not a height</title>
<style>
${css}
</style>
<div id="root"></div>
<script type="module">
${js}
</script>
`,
)

console.log(`wrote ${out}`)
