import assert from 'assert';
import { isOriginAllowed } from '../src/utils/cors.js';

console.log('====================================================');
console.log('FINFLOW — SECURITY & INTEGRITY REGRESSION TEST SUITE');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

// 1. CORS Allowlist Tests
console.log('Test 1: CORS Allowlist & Preview Origin Security');
const prodConfig = {
  nodeEnv: 'production',
  corsOrigins: ['https://finflow.vercel.app'],
  corsPreviewOrigins: ['https://finflow-git-preview-123.vercel.app'],
};

check(isOriginAllowed('https://finflow.vercel.app', prodConfig) === true, 'Exact production origin allowed');
check(
  isOriginAllowed('https://finflow-git-preview-123.vercel.app', prodConfig) === true,
  'Explicitly approved preview origin allowed'
);
check(
  isOriginAllowed('https://evil-attacker.vercel.app', prodConfig) === false,
  'Unapproved .vercel.app origin rejected'
);
check(
  isOriginAllowed('http://localhost:5173', prodConfig) === false,
  'Localhost rejected in production'
);
check(
  isOriginAllowed(undefined, prodConfig) === true,
  'Requests without Origin header (health checks/mobile) allowed'
);

const devConfig = {
  nodeEnv: 'development',
  corsOrigins: ['https://finflow.vercel.app'],
  corsPreviewOrigins: [],
};

check(
  isOriginAllowed('http://localhost:5173', devConfig) === true,
  'Localhost allowed in development'
);
check(
  isOriginAllowed('https://evil-localhost.com', devConfig) === false,
  'Spoofed localhost domain rejected in development'
);

console.log('\n====================================================');
console.log(`TEST RESULTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
