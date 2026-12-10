#!/usr/bin/env node
// Sends one short test email to the team, using the SMTP secret exactly as the functions do.
// Reads SMTP_JSON and TEAM_EMAILS from the environment; prints no values.
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(path.resolve('functions/package.json'));
const nodemailer = require('nodemailer');

let smtp;
try {
  smtp = JSON.parse(process.env.SMTP_JSON ?? '');
} catch {
  console.error('::error::The SMTP secret is not valid JSON');
  process.exit(1);
}
const missing = ['host', 'port', 'user', 'pass', 'from'].filter((k) => !smtp?.[k]);
if (missing.length) {
  console.error(`::error::The SMTP secret is missing: ${missing.join(', ')}`);
  process.exit(1);
}
const to = (process.env.TEAM_EMAILS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (!to.length) {
  console.error('::error::TEAM_EMAILS is empty');
  process.exit(1);
}

const port = Number(smtp.port) || 587;
const transport = nodemailer.createTransport({
  host: smtp.host,
  port,
  secure: port === 465,
  auth: { user: smtp.user, pass: smtp.pass },
});
try {
  await transport.sendMail({
    from: smtp.from,
    to: to.join(', '),
    subject: 'Books by Ajith: website email check',
    text: 'This is a test from the website. Order emails are working. No action is needed.',
  });
  console.log(`Test email sent to ${to.length} team address(es).`);
} catch (e) {
  console.error(`::error::Sending failed: ${e?.code ?? ''} ${e?.responseCode ?? ''}`);
  process.exit(1);
}
