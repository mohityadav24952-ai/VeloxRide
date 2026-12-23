// Starts the backend (3000) and the website (5180) in one terminal. Ctrl+C stops both.
import { spawn } from 'node:child_process'

// Links in emails must open the development website, not the API port
const env = { SITE_URL: 'http://localhost:5180', ...process.env }
const run = (folder, ...args) => spawn(process.execPath, args, { cwd: folder, stdio: 'inherit', env })
const children = [
  run('Backend', '--watch', 'server.js'),
  run('frontend', 'node_modules/vite/bin/vite.js'),
]

const stop = () => children.forEach(child => child.kill())
children.forEach(child => child.on('exit', stop))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
