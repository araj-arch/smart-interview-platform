import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { aiService } from '../services/aiService.js';
import User from '../models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../../uploads/resumes');

export const uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a PDF resume to upload' });
    }

    const filePath = path.join(uploadDir, req.file.filename);
    const buffer = await fs.readFile(filePath);

    res.status(202).json({
      success: true,
      message: 'Resume received. Parsing...',
      fileName: req.file.filename,
      originalName: req.file.originalname,
    });

    // Regex parse (fast, synchronous)
    const result = await aiService.parseResume(buffer, req.file.filename);
    const userId = req.user._id;

    if (result.ok && result.data && result.data.success) {
      const parsed = result.data.data || {};
      await User.findByIdAndUpdate(userId, {
        resume: { fileName: req.file.filename, originalName: req.file.originalname, filePath, parsed },
      });
      console.log('Resume parsed (regex) and saved for', req.user.email);
    } else {
      await User.findByIdAndUpdate(userId, {
        resume: {
          fileName: req.file.filename,
          originalName: req.file.originalname,
          filePath,
          parsed: null,
          parseError: result.message || 'AI parsing unavailable',
        },
      });
    }

    // AI extraction (background, merges with regex result)
    aiService.extractResumeFile(buffer, req.file.filename).then(async (aiResult) => {
      try {
        if (aiResult.ok && aiResult.data && aiResult.data.success) {
          const aiParsed = aiResult.data.data || {};
          const current = await User.findById(userId);
          const existing = current?.resume?.parsed || {};

          // Treat "Not detected" / "" as empty so a missing value never
          // overwrites a real one (this is what broke name detection).
          const clean = (value) => {
            const text = typeof value === 'string' ? value.trim() : '';
            return !text || /^not\s+detected$/i.test(text) ? '' : text;
          };
          const realList = (list) => {
            if (!Array.isArray(list)) return [];
            return list
              .map((item) => (typeof item === 'string' ? item.trim() : ''))
              .filter((item) => item && !/^not\s+detected$/i.test(item));
          };
          // Prefer the existing (regex) list when it has real entries,
          // otherwise fall back to the AI list.
          const pickList = (existingList, aiList) => {
            const a = realList(existingList);
            const b = realList(aiList);
            if (a.length) return a;
            if (b.length) return b;
            return ['Not detected'];
          };

          // The regex heuristic is deterministic and now robust, so trust it
          // first for the name; fall back to the LLM when it finds nothing.
          const name = clean(existing.name) || clean(aiParsed.name) || 'Not detected';

          const merged = {
            name,
            email: clean(existing.email) || clean(aiParsed.email) || 'Not detected',
            phone: clean(existing.phone) || clean(aiParsed.phone) || 'Not detected',
            skills: pickList(existing.skills, aiParsed.skills),
            education: pickList(existing.education, aiParsed.education),
            projects: pickList(existing.projects, aiParsed.projects),
            experience: pickList(existing.experience, aiParsed.experience),
          };
          await User.findByIdAndUpdate(userId, { 'resume.parsed': merged });
          console.log('Resume AI-extracted and merged for', req.user.email);
        }
      } catch (saveErr) {
        console.error('AI extraction save error:', saveErr.message);
      }
    }).catch((err) => {
      console.error('AI extraction failed:', err.message);
    });

    try {
      await fs.access(filePath);
      await fs.unlink(filePath);
    } catch (_) {
      /* ignore cleanup errors */
    }
  } catch (err) {
    console.error('Resume upload error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Could not process the resume. Please try again.' });
    }
  }
};

export const getResume = async (req, res) => {
  try {
    res.json({ success: true, resume: req.user.resume || null });
  } catch (err) {
    console.error('Get resume error:', err.message);
    res.status(500).json({ success: false, message: 'Could not load resume information' });
  }
};

export const analyzeResume = async (req, res) => {
  try {
    const { jdText } = req.body || {};

    // Rate limit: max 5 analyses per user
    const now = Date.now();
    if (!req.user.analysisReset || (now - new Date(req.user.analysisReset).getTime() > 3600000)) {
      req.user.analysisCount = 0;
      req.user.analysisReset = now;
    }
    if ((req.user.analysisCount || 0) >= 5) {
      return res.status(429).json({
        success: false,
        message: 'Analysis limit reached (5 per hour). Please try again later.',
      });
    }

    // Get resume text from parsed data
    const resume = req.user.resume;
    if (!resume || !resume.parsed) {
      return res.status(400).json({
        success: false,
        message: 'No resume found. Please upload a resume first.',
      });
    }

    const parsed = resume.parsed;
    // Build resume text from parsed data for the LLM
    const parts = [];
    if (parsed.name) parts.push(`Name: ${parsed.name}`);
    if (parsed.email) parts.push(`Email: ${parsed.email}`);
    if (parsed.phone) parts.push(`Phone: ${parsed.phone}`);
    if (parsed.skills?.length) parts.push(`Skills: ${parsed.skills.join(', ')}`);
    if (parsed.education?.length) parts.push(`Education:\n${parsed.education.join('\n')}`);
    if (parsed.experience?.length) parts.push(`Experience:\n${parsed.experience.join('\n')}`);
    if (parsed.projects?.length) parts.push(`Projects:\n${parsed.projects.join('\n')}`);
    const resumeText = parts.join('\n\n');

    if (resumeText.length < 50) {
      return res.status(400).json({
        success: false,
        message: 'Resume does not contain enough text for analysis.',
      });
    }

    const result = await aiService.analyzeResume(resumeText, jdText);

    if (result.ok && result.data && result.data.success) {
      req.user.analysisCount = (req.user.analysisCount || 0) + 1;
      req.user.resume.analysis = result.data.data;
      await req.user.save();
      return res.json({ success: true, analysis: result.data.data });
    } else {
      return res.status(502).json({
        success: false,
        message: result.data?.message || 'Analysis service temporarily unavailable.',
      });
    }
  } catch (err) {
    console.error('Resume analysis error:', err.message);
    res.status(500).json({ success: false, message: 'Could not analyze resume. Please try again.' });
  }
};
