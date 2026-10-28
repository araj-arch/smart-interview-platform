import { Router } from 'express';
import {
  createInterview,
  listInterviews,
  getInterview,
  completeInterview,
  generateFollowUp,
  executeCode,
  checkCSResume,
  converseAction,
  cancelInterview,
  deleteInterviews,
  appendTranscript,
  fetchTranscript,
} from '../controllers/interviewController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.post('/', protect, createInterview);
router.get('/', protect, listInterviews);
router.post('/delete', protect, deleteInterviews);
router.get('/:id/transcript', protect, fetchTranscript);
router.post('/:id/transcript', protect, appendTranscript);
router.get('/:id', protect, getInterview);
router.post('/:id/complete', protect, completeInterview);
router.post('/:id/cancel', protect, cancelInterview);
router.post('/action/follow-up', protect, generateFollowUp);
router.post('/action/execute-code', protect, executeCode);
router.post('/action/check-cs-resume', protect, checkCSResume);
router.post('/action/converse', protect, converseAction);

export default router;
