export const config = {
  apiUrl: import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api',
  aiUrl: import.meta.env.VITE_AI_URL || 'http://127.0.0.1:8000/api/ai',
  demoMode: String(import.meta.env.VITE_DEMO_MODE).toLowerCase() === 'true',
  demoEmail: import.meta.env.VITE_DEMO_EMAIL || 'demo@example.com',
  demoPassword: import.meta.env.VITE_DEMO_PASSWORD || 'DemoPass123!',
};
