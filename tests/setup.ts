// ABOUTME: Test setup file to configure Jest environment and cleanup
// ABOUTME: Sets NODE_ENV, test timeouts, and handles cleanup for async resources

process.env.NODE_ENV = 'test';

// Set test timeout to 10 seconds (default is 5s)
jest.setTimeout(10000);

// Track active timers and intervals for cleanup
const activeTimers = new Set<NodeJS.Timeout>();
const activeIntervals = new Set<NodeJS.Timeout>();

const originalSetTimeout = global.setTimeout;
const originalSetInterval = global.setInterval;
const originalClearTimeout = global.clearTimeout;
const originalClearInterval = global.clearInterval;

// Override setTimeout to track timers
global.setTimeout = ((fn: any, delay: any, ...args: any[]) => {
  const timer = originalSetTimeout(fn, delay, ...args);
  activeTimers.add(timer);
  return timer;
}) as typeof setTimeout;

// Override setInterval to track intervals
global.setInterval = ((fn: any, delay: any, ...args: any[]) => {
  const interval = originalSetInterval(fn, delay, ...args);
  activeIntervals.add(interval);
  return interval;
}) as typeof setInterval;

// Override clearTimeout to untrack timers
global.clearTimeout = (timer: NodeJS.Timeout) => {
  activeTimers.delete(timer);
  return originalClearTimeout(timer);
};

// Override clearInterval to untrack intervals
global.clearInterval = (interval: NodeJS.Timeout) => {
  activeIntervals.delete(interval);
  return originalClearInterval(interval);
};

// Clean up after each test
afterEach(() => {
  // Clear all active timers
  activeTimers.forEach((timer) => {
    originalClearTimeout(timer);
  });
  activeTimers.clear();

  // Clear all active intervals
  activeIntervals.forEach((interval) => {
    originalClearInterval(interval);
  });
  activeIntervals.clear();
});

// Global cleanup
afterAll(() => {
  // Force clear any remaining timers/intervals
  activeTimers.forEach((timer) => originalClearTimeout(timer));
  activeIntervals.forEach((interval) => originalClearInterval(interval));
  activeTimers.clear();
  activeIntervals.clear();
});
