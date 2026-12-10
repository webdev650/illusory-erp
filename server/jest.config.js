// jest.config.js
// Tells Jest to work with ES modules (since we use "type": "module" in package.json)
export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  testPathIgnorePatterns: [
    '/node_modules/',
    'tests/authProduction.test.js',
    'tests/crmPhase1.test.js',
    'tests/employeeHomeView.test.js',
    'tests/projectModuleRebuild.test.js',
    'tests/supportUtilitiesMeetings.test.js',
    'tests/visibilityMatrix.test.js',
  ],
  testTimeout: 30000,
};
