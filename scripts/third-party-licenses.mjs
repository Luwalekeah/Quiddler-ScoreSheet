// Writes public/third-party-licenses.txt from what is installed. It runs before
// every build, so the list cannot fall behind the lock file.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const LICENSE_FILE = /^(licen[cs]e|copying|notice)/i
const CODE_FILE = /\.([cm]?[jt]s|json)$/i
// The Dockerfile removes these from the image, which does not resize images.
const NOT_SHIPPED = /(^|\/)node_modules\/(sharp|@img\/[^/]+)$/
// A build tool, but its base styles end up in the CSS that browsers receive.
const SHIPPED_DEV_DEPENDENCIES = new Set(['node_modules/tailwindcss'])

const read = (path) => readFileSync(path, 'utf8').trim()
const isLicense = (entry) =>
  entry.isFile() && LICENSE_FILE.test(entry.name) && !CODE_FILE.test(entry.name)
const entries = (dir) =>
  readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))
const section = (title, body) => `== ${title}\n\n${body}\n`

function packageSections() {
  const { packages } = JSON.parse(read('package-lock.json'))
  const sections = []
  for (const [path, info] of Object.entries(packages).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    if (path === '' || NOT_SHIPPED.test(path)) continue
    if (info.dev && !SHIPPED_DEV_DEPENDENCIES.has(path)) continue
    // Packages for other platforms are in the lock file but not installed.
    if (!existsSync(join(path, 'package.json'))) continue

    const { name, version, license = 'not declared' } = JSON.parse(read(join(path, 'package.json')))
    const texts = entries(path)
      .filter(isLicense)
      .map((entry) => read(join(path, entry.name)))
    sections.push(
      section(
        `${name} ${version} (${license})`,
        texts.join('\n\n') || `The package has no license file. It declares: ${license}.`,
      ),
    )
  }
  return sections
}

/** Code that Next.js copies into its own package, each part with its own license. */
function vendoredSections(root = 'node_modules/next/dist/compiled', dir = root) {
  return entries(dir).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return vendoredSections(root, path)
    if (!isLicense(entry)) return []
    return [section(`vendored in next: ${relative(root, dir)}`, read(path))]
  })
}

const sections = [
  section('Geist and Geist Mono fonts (OFL-1.1)', read('licenses/Geist-OFL.txt')),
  ...packageSections(),
  ...vendoredSections(),
]

writeFileSync(
  'public/third-party-licenses.txt',
  `Third party software in Quiddler ScoreSheet\n\n${sections.join('\n')}`,
)
