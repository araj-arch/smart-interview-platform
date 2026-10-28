const HR_QUESTIONS = [
  { text: 'Tell me about yourself.', category: 'HR' },
  { text: 'What are your strengths?', category: 'HR' },
  { text: 'Why should we hire you?', category: 'HR' },
  { text: 'Where do you see yourself in five years?', category: 'HR' },
  { text: 'What is your greatest weakness and how do you manage it?', category: 'HR' },
  { text: 'Why do you want this job?', category: 'HR' },
  { text: 'Tell me about a time you faced a challenge at work or college.', category: 'HR' },
];

const SKILL_QUESTIONS = {
  python: 'Explain the difference between a list and a tuple in Python. When would you use each?',
  'machine learning': 'Explain the difference between supervised and unsupervised learning with examples.',
  'deep learning': 'What is overfitting in deep learning and how can it be prevented?',
  tensorflow: 'What is a tensor in TensorFlow and how does a model training loop work?',
  react: 'Explain the difference between props and state in React.',
  javascript: 'Explain the difference between let, const and var in JavaScript.',
  node: 'How does the Node.js event loop work?',
  'node.js': 'How does the Node.js event loop work?',
  express: 'What is middleware in Express.js and how is it used?',
  mongodb: 'Explain the difference between SQL and NoSQL databases, and when MongoDB is a good choice.',
  mysql: 'What is the difference between INNER JOIN and LEFT JOIN in SQL?',
  sql: 'What is a primary key and what is an index in a database?',
  django: 'What is the difference between a Django project and a Django app?',
  flask: 'What is the role of WSGI in a Flask application?',
  html: 'What is the difference between block and inline elements in HTML?',
  css: 'Explain the difference between margin and padding in CSS.',
  bootstrap: 'How does the Bootstrap grid system work?',
  tailwind: 'How does Tailwind CSS work compared to traditional CSS frameworks?',
  java: 'Explain the difference between == and .equals() in Java.',
  'c++': 'What is the difference between a pointer and a reference in C++?',
  'c#': 'What is the difference between an abstract class and an interface in C#?',
  'c': 'What is the difference between a pointer and a reference in C?',
  git: 'What is the difference between Git merge and Git rebase?',
  github: 'What is a pull request and how do you review one?',
  docker: 'What is the difference between a Docker image and a Docker container?',
  kubernetes: 'What is a Kubernetes pod and how is it different from a container?',
  aws: 'Explain the difference between EC2 and Lambda in AWS.',
  azure: 'What are the main services offered by Microsoft Azure?',
  rest: 'What are the key principles of REST API design?',
  api: 'What is an API and what are the common HTTP methods used?',
  pandas: 'How do you handle missing values in a pandas DataFrame?',
  numpy: 'What is vectorization in NumPy and why is it useful?',
  'data analysis': 'Explain the difference between correlation and causation.',
  'data science': 'What are the main steps in a typical data science project?',
  'data analytics': 'Explain the difference between correlation and causation.',
  statistics: 'What is the difference between mean, median and mode?',
  excel: 'How would you use Excel functions to summarize a dataset?',
  android: 'Explain the Android activity lifecycle.',
  flutter: 'What is the difference between StatefulWidget and StatelessWidget in Flutter?',
  firebase: 'What is Firebase and what services does it provide?',
  spring: 'What is dependency injection in Spring?',
  'c programming': 'What is the difference between a stack and a heap in C?',
  linux: 'What is the difference between soft links and hard links in Linux?',
  oops: 'Explain the four pillars of Object-Oriented Programming.',
  'object oriented': 'Explain the four pillars of Object-Oriented Programming.',
  'object oriented programming': 'Explain the four pillars of Object-Oriented Programming.',
  networking: 'Explain the difference between TCP and UDP.',
  'operating system': 'What is the difference between a process and a thread?',
  dsa: 'What is the difference between a stack and a queue?',
  algorithms: 'What is the time complexity of binary search and why?',
};

const GENERIC_TECHNICAL = [
  { text: 'Explain a technical project you have worked on and the challenges you faced.', category: 'Resume Based' },
  { text: 'How do you keep your technical skills up to date?', category: 'Technical' },
  { text: 'Describe how you would approach debugging a complex issue.', category: 'Technical' },
];

export function generateFallbackQuestions(resume, count = 10) {
  const questions = [];

  const skills = (resume && resume.skills) || [];
  const projects = (resume && resume.projects) || [];
  const education = (resume && resume.education) || [];
  const experience = (resume && resume.experience) || [];

  for (const skill of skills) {
    const key = String(skill).toLowerCase().trim();
    const direct = SKILL_QUESTIONS[key];
    const matched = direct || Object.keys(SKILL_QUESTIONS).find((k) => key.includes(k));
    if (matched) {
      questions.push({ text: SKILL_QUESTIONS[matched], category: 'Technical', skill });
    }
  }

  for (const project of projects) {
    const name = typeof project === 'string' ? project : project.name;
    if (name && String(name).toLowerCase() !== 'not detected') {
      questions.push({
        text: `Explain the project "${name}". What problem did it solve and what was your role?`,
        category: 'Resume Based',
      });
    }
  }

  for (const edu of education) {
    const text = typeof edu === 'string' ? edu : `${edu.degree || ''} at ${edu.institution || ''}`;
    if (text && !text.toLowerCase().includes('not detected')) {
      questions.push({ text: `Tell me about your education: ${text}`, category: 'Resume Based' });
    }
  }

  for (const exp of experience) {
    const text = typeof exp === 'string' ? exp : `${exp.role || ''} at ${exp.company || ''}`;
    if (text && !text.toLowerCase().includes('not detected')) {
      questions.push({ text: `Tell me about your experience as ${text}.`, category: 'Resume Based' });
    }
  }

  for (const q of HR_QUESTIONS) {
    if (questions.length < count) questions.push(q);
  }
  for (const q of GENERIC_TECHNICAL) {
    if (questions.length < count) questions.push(q);
  }

  while (questions.length < count) {
    const q = HR_QUESTIONS[questions.length % HR_QUESTIONS.length];
    if (!questions.includes(q)) questions.push(q);
    else break;
  }

  return questions.slice(0, count);
}
