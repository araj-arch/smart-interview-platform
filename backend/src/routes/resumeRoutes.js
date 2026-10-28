import { Router } from 'express';
import { uploadResume, getResume, analyzeResume } from '../controllers/resumeController.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.post('/upload', protect, upload.single('resume'), uploadResume);
router.get('/', protect, getResume);
router.post('/analyze', protect, analyzeResume);

export default router;
