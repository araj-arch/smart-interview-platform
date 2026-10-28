import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ success: true, message: 'Smart Interview backend is running', service: 'node-backend' });
});

export default router;
