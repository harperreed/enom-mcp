// ABOUTME: Test suite for the main application entry point
// ABOUTME: Tests application startup and basic functionality

import * as path from 'path';

describe('Application', () => {
  test('should be able to import main module without errors', () => {
    expect(() => {
      require('../src/index');
    }).not.toThrow();
  });

  test('should have main entry point file', () => {
    const indexPath = path.resolve(__dirname, '../src/index.ts');
    expect(() => require(indexPath)).not.toThrow();
  });
});