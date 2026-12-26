const fs = require('node:fs')
const esbuild = require('esbuild')
const read = (file) => fs.readFileSync(file, 'utf8')
const js = esbuild.buildSync({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  write: false,
  legalComments: 'inline',
  charset: 'utf8',
  target: 'es2022',
}).outputFiles[0].text
const css = esbuild.transformSync(read('src/style.css'), {
  loader: 'css',
  minify: true,
  charset: 'utf8',
}).code
const html = read('src/template.html')
  .replace('/*VERSION*/', require('./package.json').version)
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'))
const licenses = [
  read('node_modules/three/LICENSE'),
  'QR Code Generator for JavaScript, Copyright (c) 2009 Kazuhiko Arase\n' +
    read('node_modules/three/LICENSE')
      .split('Permission is hereby')[1]
      .replace(/^/, 'Permission is hereby'),
].join('\n')
fs.writeFileSync('index.html', html + '\n<!--\n' + licenses + '\n-->\n')
console.log('index.html', fs.statSync('index.html').size, 'bytes')
