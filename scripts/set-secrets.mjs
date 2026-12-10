#!/usr/bin/env node
// Sets every Cloud Functions secret in Google Secret Manager, prompting for each value.
// Values are typed with hidden input and piped straight to the Firebase CLI; nothing is
// printed or stored. Optional integrations you skip are set to "disabled".
//   pnpm exec node scripts/set-secrets.mjs --project <id>
//   pnpm exec node scripts/set-secrets.mjs --project <id> --only SMTP,TEAM_EMAILS
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';

// The five secrets stored in Secret Manager (it bills each stored secret beyond six).
// SMTP, TELEGRAM and WHATSAPP each bundle several values as JSON.
const SECRETS = [
  {
    name: 'SMTP',
    fields: [
      { key: 'host', help: 'SMTP server host name, e.g. smtp.gmail.com' },
      { key: 'port', help: 'SMTP port: 465 (SSL) or 587 (STARTTLS)' },
      { key: 'user', help: 'SMTP user name (usually the sending email address)' },
      { key: 'pass', help: 'SMTP password or app password' },
      { key: 'from', help: 'Sender shown on emails, e.g. Books <orders@your-domain>' },
    ],
  },
  { name: 'TEAM_EMAILS', help: 'Comma-separated addresses that receive new-order emails' },
  { name: 'HASH_SALT', help: 'Leave empty to generate a random value (recommended)', generate: true },
  {
    name: 'TELEGRAM',
    optional: true,
    fields: [
      { key: 'token', help: 'Optional. Telegram bot token. Leave empty to disable Telegram alerts' },
      { key: 'chatId', help: 'Optional. Telegram chat ID. Leave empty to disable Telegram alerts' },
    ],
  },
  {
    name: 'WHATSAPP',
    optional: true,
    fields: [
      { key: 'token', help: 'Optional. WhatsApp Cloud API permanent token. Leave empty to disable' },
      { key: 'phoneNumberId', help: 'Optional. WhatsApp Cloud API phone number ID. Leave empty to disable' },
    ],
  },
];

const args = process.argv.slice(2);
const project = args[args.indexOf('--project') + 1];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
if (!args.includes('--project') || !project) {
  console.error('Usage: set-secrets.mjs --project <firebase-project-id> [--only NAME,NAME]');
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const write = rl._writeToOutput.bind(rl);
    let prompted = false;
    rl._writeToOutput = (s) => {
      if (!prompted) {
        write(s);
        prompted = true;
      } else if (s.includes('\n')) write('\n');
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function setSecret(name, value) {
  return new Promise((resolve, reject) => {
    const p = spawn(
      'pnpm',
      [
        'exec',
        'firebase',
        'functions:secrets:set',
        name,
        '--project',
        project,
        '--data-file',
        '-',
        '--force',
      ],
      {
        stdio: ['pipe', 'inherit', 'inherit'],
      },
    );
    p.stdin.end(value);
    p.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${name}: firebase exited with ${code}`)),
    );
  });
}

for (const s of SECRETS) {
  if (only && !only.includes(s.name)) continue;
  let value;
  if (s.fields) {
    const o = {};
    for (const f of s.fields) {
      console.log(`\n${s.name}.${f.key} — ${f.help}`);
      o[f.key] = await askHidden(`${s.name}.${f.key}: `);
    }
    const empty = Object.values(o).filter((v) => !v).length;
    if (empty && s.optional && empty === s.fields.length) value = 'disabled';
    else if (empty) {
      console.error(
        `${s.name}: every value is required${s.optional ? ' (or leave all empty to disable)' : ''}.`,
      );
      process.exit(1);
    } else value = JSON.stringify(o);
  } else {
    console.log(`\n${s.name} — ${s.help}`);
    value = await askHidden(`${s.name}: `);
    if (!value && s.generate) value = randomBytes(32).toString('hex');
    if (!value) {
      console.error(`${s.name} is required.`);
      process.exit(1);
    }
  }
  await setSecret(s.name, value);
  console.log(`${s.name}: saved.`);
}
console.log('\nAll secrets set. Deploy functions again so they pick up the new versions.');
