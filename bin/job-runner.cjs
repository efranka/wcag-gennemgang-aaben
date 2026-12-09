#!/usr/bin/env node
// Kører en wcag-kommando som baggrundsjob og skriver resultatet, så MCP-serveren (og en ny samtale) kan se, om den er færdig.
//   node bin/job-runner.cjs <jobfil.json> <logfil> <cwd> -- <argumenter til wcag.cjs …>
// Jobfilen skrives af mcp-server.cjs; her sættes status, returkode og sluttid. Kun Node, ingen afhængigheder.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const [jobfil, logfil, cwd] = process.argv.slice(2, 5);
const args = process.argv.slice(process.argv.indexOf('--') + 1);
const laes = () => { try { return JSON.parse(fs.readFileSync(jobfil, 'utf8')); } catch { return {}; } };
const skriv = (o) => fs.writeFileSync(jobfil, JSON.stringify({ ...laes(), ...o }, null, 2) + '\n');

const log = fs.openSync(logfil, 'a');
skriv({ status: 'koerer', runnerPid: process.pid });
const c = spawn(process.execPath, [path.join(__dirname, 'wcag.cjs'), ...args], { cwd, stdio: ['ignore', log, log], env: { ...process.env, FORCE_COLOR: '0' } });
c.on('error', (e) => { fs.writeSync(log, `\nKunne ikke starte: ${e.message}\n`); skriv({ status: 'faerdig', rc: 1, slut: new Date().toISOString() }); process.exit(1); });
c.on('exit', (rc, signal) => { skriv({ status: 'faerdig', rc: rc == null ? 1 : rc, signal: signal || null, slut: new Date().toISOString() }); process.exit(0); });
