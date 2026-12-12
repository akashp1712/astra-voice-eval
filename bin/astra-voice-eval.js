#!/usr/bin/env node
import { defaultIo } from '../src/io.js';
import { runVoice } from '../src/voice-cli.js';

const argv = process.argv.slice(2);
if (argv[0] === '--version' || argv[0] === '-v') {
  console.log('0.1.0');
} else {
  runVoice(argv, defaultIo('astra-voice-eval')).then(
    (code) => { process.exitCode = code; },
    (err) => { console.error('astra-voice-eval: ' + err.message); process.exitCode = 1; },
  );
}
