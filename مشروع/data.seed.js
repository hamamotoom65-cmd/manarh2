// Frontend seed data (mirrors backend/mysql/seed.sql)
window.SEED = window.SEED || {};

window.SEED.grammarRules = [
  { id: 1, name: 'المضارع البسيط' },
  { id: 2, name: 'المضارع المستمر' },
  { id: 3, name: 'الماضي البسيط' },
  { id: 4, name: 'الماضي المستمر' },
  { id: 5, name: 'أدوات التعريف' },
  { id: 6, name: 'الصفات والظروف' },
  { id: 7, name: 'ضمائر الملكية' },
  { id: 8, name: 'أزمنة المضارع التام' },
  { id: 9, name: 'الجمل الشرطية' },
  { id: 10, name: 'المبني للمجهول' }
];

window.SEED.grades = [
  { id: 1, name: 'الصف السابع', code: 'G7', description: 'الصف السابع' },
  { id: 2, name: 'الصف الثامن', code: 'G8', description: 'الصف الثامن' },
  { id: 3, name: 'الصف التاسع', code: 'G9', description: 'الصف التاسع' },
  { id: 4, name: 'الصف العاشر', code: 'G10', description: 'الصف العاشر' }
];

window.SEED.exams = [
  {
    id: 1,
    title: 'الدرس الأول انجليزي - أنماط الحياة',
    subject: 'اللغة الإنجليزية',
    date: '2023-10-15',
    duration: '30 دقيقة',
    questions: [
      { type: 'multiple-choice', question: 'Look at the pictures. Are the lifestyles of these people similar to yours?', options: ['Yes','No'], answer: 'Yes', ruleId: 1 },
      { type: 'multiple-choice', question: 'Listen to the dialogue. Where do the children live?', options: ['Village','City','Desert','Mountain'], answer: 'Village', ruleId: 2 },
      { type: 'multiple-choice', question: 'Why is it difficult to be a member of the Nyangatom tribe?', options: ['Because of their work','Because of their clothes','Because they travel a lot','Because of school'], answer: 'Because of their work', ruleId: 3 },
      { type: 'multiple-choice', question: "Complete: 'She _____ (cook) lunch right now.'", options: ['cooks','is cooking','cook','cooking'], answer: 'is cooking', ruleId: 4 },
      { type: 'multiple-choice', question: "What does 'cattle' mean?", options: ['Animals raised for food','Type of house','Traditional clothes','A plant'], answer: 'Animals raised for food', ruleId: 5 },
      { type: 'true-false', question: "'Children in the desert work hard every day.' Fact or Opinion?", options: ['Fact','Opinion'], answer: 'Fact', ruleId: 6 },
      { type: 'multiple-choice', question: 'Do you think explorers have an easy life?', options: ['Yes','No'], answer: 'No', ruleId: 7 },
      { type: 'multiple-choice', question: "Complete: 'They _____ (go) to school every morning.'", options: ['goes','go','going','gone'], answer: 'go', ruleId: 8 },
      { type: 'multiple-choice', question: "Complete the sentence: 'My favourite cultural activity is _____. '", options: ['Painting','Reading','Cooking','Dancing'], answer: 'Painting', ruleId: 9 },
      { type: 'multiple-choice', question: "Find the word: 'Animals that live on farms'", options: ['Cattle','Fish','Birds','Dogs'], answer: 'Cattle', ruleId: 10 }
    ]
  },
  {
    id: 2,
    title: 'الدرس الثاني انجليزي - الأبطال',
    subject: 'اللغة الإنجليزية',
    date: '2023-10-22',
    duration: '45 دقيقة',
    questions: [
      { type: 'matching', question: 'Match the heroes to their categories:', options: ['Sports/Film stars','People who overcame challenges','Story heroes'], answer: ['Sports/Film stars','People who overcame challenges','Story heroes'], ruleId: 1 },
      { type: 'multiple-answer', question: 'Which adjectives describe the hero?', options: ['Brave','Honest','Lazy','Focused'], answer: ['Brave','Honest','Focused'], ruleId: 2 },
      { type: 'true-false', question: "Rufaida's work was the same during war and peace.", options: ['True','False'], answer: 'False', ruleId: 3 },
      { type: 'multiple-choice', question: "Complete: 'While Raed _____ (walk) to work, he _____ (find) a wallet full of money.'", options: ['walked / finds','was walking / found','walks / found','was walking / find'], answer: 'was walking / found', ruleId: 4 },
      { type: 'multiple-choice', question: 'In what ways was Rufaida brave?', options: ['She helped people during wars','She ignored people in need','She stayed at home','She only wrote letters'], answer: 'She helped people during wars', ruleId: 5 },
      { type: 'multiple-answer', question: 'Sequence the events:', options: ['First, the child ran','Next, the hero rescued him','Then, everyone clapped','Finally, they went home'], answer: ['Next, the hero rescued him','Finally, they went home'], ruleId: 6 },
      { type: 'multiple-choice', question: 'Write a story about a hero you know. Which tense should you use?', options: ['Present Simple','Past Simple and Past Continuous','Future Simple','Present Continuous'], answer: 'Past Simple and Past Continuous', ruleId: 7 },
      { type: 'multiple-choice', question: 'What makes someone a good example to others?', options: ['Being selfish','Helping others','Ignoring problems','Being lazy'], answer: 'Helping others', ruleId: 8 },
      { type: 'multiple-choice', question: "What does 'to grab' mean?", options: ['To take quickly','To run slowly','To read carefully','To give politely'], answer: 'To take quickly', ruleId: 9 },
      { type: 'multiple-choice', question: 'Name your classroom after a hero. What is the goal?', options: ['To decorate the walls','To honor heroes','To make homework','To clean the floor'], answer: 'To honor heroes', ruleId: 10 }
    ]
  }
];

window.SEED.lessons = [
  {
    id: 1,
    title: 'تعلم اللغة الإنجليزية - المستوى الأول',
    subject: 'اللغة الإنجليزية',
    level: 'المبتدئ',
    duration: '45 دقيقة',
    teacher: 'أ. أحمد محمد',
    videoId: 'U2hoVpSYo9Y',
    description: 'تعلم أساسيات اللغة الإنجليزية والمفردات الأساسية للمبتدئين',
    questions: [
      { q: 'Which is correct?', options: ['She go to the library every day','She goes to the library every day','She going to the library every day','She gone to the library every day'], answer: 'She goes to the library every day', ruleId: 1 },
      { q: 'I usually eat breakfast at 7 o’clock.', options: ['True','False'], answer: 'True', ruleId: 2 },
      { q: 'Choose the correct question for the answer "I play football after school":', options: ['Do you plays football after school?','Do you play football after school?','Does you play football after school?','You play football after school?'], answer: 'Do you play football after school?', ruleId: 3 }
    ]
  },
  {
    id: 2,
    title: 'تعلم اللغة الإنجليزية - المستوى الثاني',
    subject: 'اللغة الإنجليزية',
    level: 'المتوسط',
    duration: '50 دقيقة',
    teacher: 'أ. سارة عبدالله',
    videoId: '5w-7NBnxfiY',
    description: 'تعلم العبارات الشائعة والمحادثات اليومية',
    questions: [
      { q: 'Look at the pictures. Are the lifestyles of these people similar to yours?', options: ['Yes','No'], answer: 'Yes', ruleId: 1 },
      { q: 'Listen to the dialogue. Where do the children live?', options: ['Village','City','Desert','Mountain'], answer: 'Village', ruleId: 2 },
      { q: 'Why is it difficult to be a member of the Nyangatom tribe?', options: ['Because of their work','Because of their clothes','Because they travel a lot','Because of school'], answer: 'Because of their work', ruleId: 3 }
    ]
  }
];
