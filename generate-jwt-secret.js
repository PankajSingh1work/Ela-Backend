#!/usr/bin/env node

const crypto = require('crypto');

console.log('\n🔐 Generating secure JWT secret...\n');

// Generate a 64-byte (512-bit) random secret
const jwtSecret = crypto.randomBytes(64).toString('hex');

console.log('Your JWT Secret:');
console.log('================');
console.log(jwtSecret);
console.log('================\n');

console.log('📋 Copy this value and add it to your Render environment variables as:');
console.log(`JWT_SECRET=${jwtSecret}\n`);

console.log('⚠️  Keep this secret secure and never commit it to version control!');
console.log('💡 This secret is used to sign and verify JWT tokens for user authentication.\n');