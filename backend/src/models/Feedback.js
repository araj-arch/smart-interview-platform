import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, unique: true },
    communicationScore: { type: Number, default: 0 },
    confidenceScore: { type: Number, default: 0 },
    technicalScore: { type: Number, default: 0 },
    emotionScore: { type: Number, default: 0 },
    overallScore: { type: Number, default: 0 },
    strengths: [String],
    weaknesses: [String],
    suggestions: [String],
  },
  { timestamps: true }
);

export default mongoose.model('Feedback', feedbackSchema);
