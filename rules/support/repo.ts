import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const repoRoot = resolve(__dirname, '../..')

export function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8')
}

// Tracked files only, so a build output or a stray local file never decides a rule. Git's globs
// know no braces, and a glob that matches nothing would leave a rule checking nothing, so that throws.
export function trackedFiles(...pathspecs: string[]): string[] {
  const out = execFileSync('git', ['ls-files', '-z', '--', ...pathspecs.map((p) => `:(glob)${p}`)], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  const files = out.split('\0').filter((path) => path !== '')
  if (files.length === 0) throw new Error(`No tracked file matches ${pathspecs.join(' ')}`)
  return files
}

// tsconfig and biome.json allow comments, which JSON.parse refuses.
export function parseJsonc(text: string): unknown {
  let json = ''
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      json += char
      if (char === '\\') json += text[++i] ?? ''
      else if (char === '"') inString = false
    } else if (char === '"') {
      inString = true
      json += char
    } else if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      json += '\n'
    } else if (char === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2) + 1
    } else {
      json += char
    }
  }
  return JSON.parse(json.replace(/,(\s*[}\]])/g, '$1'))
}

export interface RuleSandbox {
  root: string
  write(path: string, content: string): void
  copyFromRepo(path: string): void
  remove(): void
}

// A throwaway tree that mirrors the repository's paths, so a rule scoped by path sees a fixture
// where it would see real code, and no red case ever lands in the real tree.
export function ruleSandbox(): RuleSandbox {
  const root = mkdtempSync(join(tmpdir(), 'anytype-calendar-rules-'))
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  return {
    root,
    write,
    copyFromRepo: (path) => {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      cpSync(join(repoRoot, path), join(root, path), { recursive: true })
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  }
}
