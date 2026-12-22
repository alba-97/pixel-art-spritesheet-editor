import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
const version = packageJson.version;
const output = `pixel-art-spritesheet-editor-${version}.vsix`;

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

rmSync(output, { force: true });
run('npm', ['run', 'build']);
run('npx', ['@vscode/vsce', 'package', '--no-dependencies', '--readme-path', 'README.marketplace.md', '--out', output]);
console.log(`Created ${output}`);
