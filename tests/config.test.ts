// ABOUTME: Test suite for configuration management
// ABOUTME: Tests environment loading and basic configuration validation

import { Config } from '../src/config';

describe('Configuration', () => {
  test('should create config instance', () => {
    expect(() => {
      new Config();
    }).not.toThrow();
  });

  test('should have basic logging capability', () => {
    const config = new Config();
    expect(config.getLogLevel()).toBeDefined();
  });
});