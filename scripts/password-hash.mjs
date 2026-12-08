import { randomBytes, scryptSync } from 'node:crypto';

if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal.');
process.stdout.write('Administrator passphrase (12+ characters, input hidden): ');
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding('utf8');
let password = '';
for await (const chunk of process.stdin) {
  if (chunk.includes('\x03')) {
    process.stdin.setRawMode(false);
    process.exit(130);
  }
  for (const character of chunk) {
    if (character === '\r' || character === '\n') {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      if (password.length < 12 || password.length > 256) throw new Error('Use 12 to 256 characters.');
      const salt = randomBytes(16);
      const hash = scryptSync(password, salt, 64);
      process.stdout.write('\nLANTERN_PASSWORD_HASH=' + salt.toString('hex') + ':' + hash.toString('hex') + '\n');
      process.exit(0);
    }
    if (character === '\x7f' || character === '\b') password = password.slice(0, -1);
    else if (character >= ' ') password += character;
  }
}
