import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    resume: {
      fileName: String,
      filePath: String,
      parsed: { type: mongoose.Schema.Types.Mixed, default: null },
      analysis: { type: mongoose.Schema.Types.Mixed, default: null },
      originalName: String,
      parseError: String,
    },
    analysisCount: { type: Number, default: 0 },
    analysisReset: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    resume: this.resume ? { fileName: this.resume.fileName, originalName: this.resume.originalName, parsed: this.resume.parsed, analysis: this.resume.analysis } : null,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
