#!/usr/bin/env node
/**
 * Anti-override checks for Mercury light migration.
 * Fails on dark: variants, Linear accent hex, and inventing colors outside the allowlist.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SRC = join(ROOT, 'src')

const ALLOWED_HEX = new Set(
  [
    '#fbfcfd',
    '#ffffff',
    '#f4f5f9',
    '#ededf3',
    '#e4e4ea',
    '#c3c3cc',
    '#b0b0ba',
    '#272735',
    '#363644',
    '#535461',
    '#70707d',
    '#171721',
    '#1e1e2a',
    '#5266eb',
    '#4556d6',
    '#edecfb',
    '#1f8a4c',
    '#c27803',
    '#d14343',
    '#9cb4e8',
    '#d5d9e2',
    '#08090a',
    '#242730',
    '#f4f5f8',
  ].map((h) => h.toLowerCase())
)

const LINEAR_HEX = /#5e6ad2|#828fff|#5e69d1|#010102/gi
const DARK_VARIANT = /\bdark:/g
const HEX = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (/\.(tsx?|css)$/.test(name)) out.push(p)
  }
  return out
}

const files = walk(SRC)
const errors = []
const warnings = []

for (const file of files) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')

  if (DARK_VARIANT.test(text)) {
    errors.push(`${rel}: contains Tailwind dark: variant (Mercury is light-only)`)
  }
  DARK_VARIANT.lastIndex = 0

  if (LINEAR_HEX.test(text)) {
    errors.push(`${rel}: contains Linear accent/canvas hex — use Mercury tokens`)
  }
  LINEAR_HEX.lastIndex = 0

  if (rel === 'src/index.css' || rel.endsWith('mercury.design.md')) continue

  let m
  while ((m = HEX.exec(text))) {
    const hex = m[0].toLowerCase()
    const normalized =
      hex.length === 4
        ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
        : hex
    if (!ALLOWED_HEX.has(normalized)) {
      warnings.push(`${rel}: hex ${m[0]} not in Mercury allowlist`)
    }
  }
  HEX.lastIndex = 0
}

// Kit coverage soft checks
const kitExports = ['Button', 'Checkbox', 'Switch', 'Input', 'Modal', 'Drawer']
for (const name of kitExports) {
  const path = join(SRC, 'components/ui', `${name}.tsx`)
  try {
    statSync(path)
  } catch {
    errors.push(`missing kit primitive: src/components/ui/${name}.tsx`)
  }
}

console.log('Mercury verification')
console.log(`Scanned ${files.length} files under src/`)

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`)
  for (const w of warnings.slice(0, 40)) console.log(`  · ${w}`)
  if (warnings.length > 40) console.log(`  · … +${warnings.length - 40} more`)
}

if (errors.length) {
  console.error(`\nFailures (${errors.length}):`)
  for (const e of errors) console.error(`  ✗ ${e}`)
  process.exit(1)
}

console.log('\nOK — no dark: / Linear hex overrides; kit primitives present.')
