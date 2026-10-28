import Interview from '../models/Interview.js';

export const getDashboard = async (req, res) => {
  try {
    const completed = await Interview.find({ userId: req.user._id, status: 'completed' }).sort({
      date: -1,
    }).select('overallScore scores date');

    const total = completed.length;
    const scores = completed.map((i) => i.overallScore || 0);
    const averageScore = total ? Math.round(scores.reduce((a, b) => a + b, 0) / total) : 0;
    const highestScore = total ? Math.max(...scores) : 0;
    const latestScore = total ? completed[0].overallScore : 0;

    const avgOf = (key) => {
      if (!total) return 0;
      return Math.round(completed.reduce((acc, i) => acc + (i.scores?.[key] || 0), 0) / total);
    };

    const dimensionScores = {
      communication: avgOf('communication'),
      confidence: avgOf('confidence'),
      technical: avgOf('technical'),
      emotion: avgOf('emotion'),
    };

    const history = completed.map((i) => ({
      id: i._id,
      date: i.date,
      overall: i.overallScore,
      communication: i.scores?.communication || 0,
      confidence: i.scores?.confidence || 0,
      technical: i.scores?.technical || 0,
      emotion: i.scores?.emotion || 0,
    }));

    res.json({
      success: true,
      data: {
        total,
        averageScore,
        highestScore,
        latestScore,
        dimensionScores,
        history,
      },
    });
  } catch (err) {
    console.error('Dashboard error:', err.message);
    res.status(500).json({ success: false, message: 'Could not load the dashboard' });
  }
};
