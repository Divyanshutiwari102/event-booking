module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  testTimeout: 30000,
  maxWorkers: 1, // all e2e suites share one test database
  // Test-only env defaults (JWT_SECRET, JWT_EXPIRES_IN, DB URLs) are loaded
  // from jest.setup.js so `npm test` needs no env vars and no flags.
  setupFiles: ['../jest.setup.js'],
  // No tests exist yet (scaffold step). Pass with zero tests instead of
  // adding fake tests; feature tests arrive in the next TDD step.
  passWithNoTests: true,
};