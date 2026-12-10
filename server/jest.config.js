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
    'tests/dashboardVerification.test.js',
    'tests/employeeVerification.test.js',
    'tests/employeeProfileVerification.test.js',
    'tests/departmentDesignation.test.js',
    'tests/payrollVerification.test.js',
  ],
  testTimeout: 30000,
};
