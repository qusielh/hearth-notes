import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pngToIco from 'png-to-ico'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const iconSvg = await readFile(resolve(root, 'resources/icon.svg'))
const traySvg = await readFile(resolve(root, 'resources/tray-icon.svg'))

await mkdir(resolve(root, 'build'), { recursive: true })
await mkdir(resolve(root, 'resources'), { recursive: true })

const icoSizes = [16, 24, 32, 48, 64, 128, 256]
const icoPngs = await Promise.all(
  icoSizes.map(async (size) => sharp(iconSvg).resize(size, size).png().toBuffer())
)
const ico = await pngToIco(icoPngs)
await writeFile(resolve(root, 'build/icon.ico'), ico)
await sharp(iconSvg).resize(512, 512).png().toFile(resolve(root, 'build/icon.png'))
await sharp(iconSvg).resize(256, 256).png().toFile(resolve(root, 'resources/icon.png'))
await sharp(traySvg).resize(32, 32).png().toFile(resolve(root, 'resources/tray.png'))
await sharp(traySvg).resize(64, 64).png().toFile(resolve(root, 'resources/tray@2x.png'))

console.log('Generated Hearth icons: build/icon.ico, build/icon.png, resources/icon.png, resources/tray.png, resources/tray@2x.png')
