// ABOUTME: Test suite for the main application entry point
// ABOUTME: Tests application startup and basic functionality

import * as path from 'path';

describe('Application', () => {
  test('should export main function without executing', () => {
    const indexModule = require('../src/index');
    expect(indexModule).toHaveProperty('main');
    expect(typeof indexModule.main).toBe('function');
  });

  test('should have main entry point file that exists', () => {
    const indexPath = path.resolve(__dirname, '../src/index.ts');
    const fs = require('fs');
    expect(fs.existsSync(indexPath)).toBe(true);
  });
});