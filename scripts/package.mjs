import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

const edition = process.argv.includes('pro') ? 'pro' : 'free';
const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
const version = packageJson.version;
const suffix = edition === 'pro' ? '-pro' : '';
const output = `pixel-art-spritesheet-editor${suffix}-${version}.vsix`;
const env = {
  ...process.env,
  PIXELART_EDITION: edition
};

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32'
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

rmSync(output, { force: true });
run('npm', ['run', 'build']);
run('npx', ['@vscode/vsce', 'package', '--no-dependencies', '--readme-path', 'README.marketplace.md', '--out', output]);
console.log(`Created ${output} (${edition})`);
