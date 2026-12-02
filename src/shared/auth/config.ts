/** Cognito + API — IDs públicos (sin secretos). */
export const cognitoConfig = {
  region: import.meta.env.VITE_COGNITO_REGION || 'us-east-2',
  userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID || 'us-east-2_HzXEJBF7U',
  clientId: import.meta.env.VITE_COGNITO_CLIENT_ID || '147upne8o8qcgtcjrp6hukr1eh',
};

export const apiBaseUrl = (
  import.meta.env.VITE_API_URL || 'https://3-145-177-172.sslip.io'
).replace(/\/$/, '');

export const cognitoDomain =
  import.meta.env.VITE_COGNITO_DOMAIN ||
  'https://whopper-king-us-east-2hzxejbf7u.auth.us-east-2.amazoncognito.com';
