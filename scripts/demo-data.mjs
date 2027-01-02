// Hand-written sample data for `npm run demo`. It is not an official syllabus and comes from no API or dataset.
const classes = from => to => Array.from({ length: to - from + 1 }, (_, index) => `Class ${from + index}`)
export const preprimary = ['Nursery', 'LKG', 'UKG']
export const allClasses = [...preprimary, ...classes(1)(12)]

// For each subject: the category, the credits, and two lesson topics for every class that takes it, in order.
const subjects = (groups, list) => list.flatMap(([name, category, credits, topics]) => groups.map((group, index) => ({ group, name, category, credits, topics: topics[index].split('|') })))

export const academic = [
  ...subjects(preprimary, [
    ['Early English', 'English', 4, ['Listening to rhymes|Naming pictures', 'Letters A to M|Letters N to Z', 'Three-letter words|Simple sentences']],
    ['Early Numbers', 'Mathematics', 4, ['Big and small|Counting to 5', 'Counting to 20|Shapes around us', 'Counting to 100|Adding with objects']],
    ['My World', 'Science', 3, ['My body|My family', 'Animals and birds|Fruits and vegetables', 'Seasons|Helpers around us']],
  ]),
  ...subjects(classes(1)(5), [
    ['English', 'English', 6, ['Sight words|Short stories', 'Naming words|Picture reading', 'Action words|Writing a paragraph', 'Tenses|Reading for meaning', 'Parts of speech|Letter writing']],
    ['Hindi', 'Hindi', 5, ['Swar|Vyanjan', 'Matras|Simple words', 'Sentences|Poems', 'Sangya and sarvanam|Short essays', 'Kriya and visheshan|Letter writing']],
    ['Mathematics', 'Mathematics', 6, ['Numbers to 100|Addition and subtraction', 'Numbers to 1000|Multiplication tables', 'Division|Money and time', 'Fractions|Perimeter and area', 'Decimals|Large numbers']],
    ['Environmental Studies', 'Science', 5, ['Plants around us|Our home', 'Food and water|Transport', 'Living and non-living|Our neighbourhood', 'Human body|Maps and directions', 'Environment|Natural resources']],
    ['Computer Basics', 'Computer Science', 4, ['Parts of a computer|Using a mouse', 'Keyboard skills|Drawing on screen', 'Files and folders|Typing text', 'Word processing|Internet safety', 'Presentations|Step-by-step thinking']],
  ]),
  ...subjects(classes(6)(10), [
    ['English', 'English', 8, ['Grammar in use|Story writing', 'Reported speech|Comprehension', 'Active and passive voice|Formal letters', 'Prose and poetry|Essay writing', 'Literature analysis|Exam writing']],
    ['Hindi', 'Hindi', 6, ['Vyakaran|Kahani lekhan', 'Sandhi|Patra lekhan', 'Samas|Nibandh lekhan', 'Gadya aur padya|Sanvad lekhan', 'Sahitya|Vyakaran revision']],
    ['Mathematics', 'Mathematics', 10, ['Integers|Ratio and proportion', 'Algebraic expressions|Triangles', 'Rational numbers|Linear equations', 'Polynomials|Coordinate geometry', 'Quadratic equations|Trigonometry']],
    ['Science', 'Science', 10, ['Food and nutrients|Light and shadows', 'Acids and bases|Motion and time', 'Cells|Force and pressure', 'Matter|Laws of motion', 'Chemical reactions|Electricity']],
    ['Social Science', 'Social Science', 8, ['Early civilisations|The globe', 'Medieval India|Our environment', 'Modern India|Resources', 'The French Revolution|Democracy', 'Nationalism in India|Economic development']],
    ['Computer Science', 'Computer Science', 6, ['Operating systems|Spreadsheets', 'HTML basics|Algorithms', 'Networks|Block programming', 'Python basics|Cyber safety', 'Python programs|Databases']],
  ]),
]

// Classes 11 and 12 choose a stream. Core English is shared by all three.
export const senior = [
  ...subjects(classes(11)(12), [
    ['English Core', 'English', 8, ['Reading skills|Note making', 'Advanced writing|Literature']],
    ['Physics', 'Science', 20, ['Units and motion|Thermodynamics', 'Electric charge|Ray optics']],
    ['Chemistry', 'Science', 20, ['Atomic structure|Chemical bonding', 'Solutions|Organic chemistry']],
    ['Mathematics', 'Mathematics', 20, ['Sets and functions|Limits', 'Matrices|Integrals']],
    ['Computer Science', 'Computer Science', 10, ['Python fundamentals|Data handling', 'Python functions|SQL databases']],
    ['Accountancy', 'Commerce', 20, ['Journal and ledger|Trial balance', 'Partnership accounts|Company accounts']],
    ['Business Studies', 'Commerce', 15, ['Forms of business|Business services', 'Management principles|Marketing']],
    ['Economics', 'Commerce', 15, ['Statistics|Consumer behaviour', 'National income|Money and banking']],
    ['History', 'Social Science', 15, ['Ancient societies|World empires', 'Themes in Indian history|The freedom movement']],
    ['Political Science', 'Social Science', 15, ['The Constitution|Political theory', 'World politics|Politics in India']],
    ['Geography', 'Social Science', 15, ['Physical geography|India and its landforms', 'Human geography|India: people and economy']],
  ]),
]
export const streams = {
  Science: ['English Core', 'Physics', 'Chemistry', 'Mathematics', 'Computer Science'],
  Commerce: ['English Core', 'Accountancy', 'Business Studies', 'Economics'],
  Humanities: ['English Core', 'History', 'Political Science', 'Geography'],
}

export const diploma = [
  { group: 'Diploma', name: 'Programming Fundamentals', category: 'Computer Science', credits: 30, topics: ['Variables and loops', 'Building a small program'] },
  { group: 'Diploma', name: 'Web Design Basics', category: 'Computer Science', credits: 10, topics: ['HTML structure', 'Styling with CSS'] },
  { group: 'Diploma', name: 'Office Tools', category: 'Computer Science', credits: 5, topics: ['Documents', 'Spreadsheets'] },
]

// Four activities for every class, with topics that suit its age.
const stage = group => preprimary.includes(group) ? 0 : Number(group.slice(6)) <= 5 ? 1 : Number(group.slice(6)) <= 8 ? 2 : Number(group.slice(6)) <= 10 ? 3 : 4
const activityTypes = [
  ['Music', 'Music', 4, ['Action rhymes|Clapping games', 'The seven swaras|Group songs', 'A first raga|Rhythm and taal', 'Harmony singing|An instrument of choice', 'Composing a tune|Stage performance']],
  ['Dance', 'Dance', 4, ['Move to the beat|Animal movements', 'Posture and footwork|A folk dance', 'Kathak basics|Expressions', 'Classical choreography|Group formations', 'Creating your own piece|Stage performance']],
  ['Art and Craft', 'Creative Arts', 3, ['Finger painting|Tearing and pasting', 'Crayons and shapes|Paper craft', 'Water colours|Clay modelling', 'Perspective drawing|Poster design', 'Portfolio work|Digital art']],
  ['Yoga and Sports', 'Sports & Yoga', 3, ['Stretching like animals|Balance games', 'Breathing|Team games', 'Surya namaskar|Athletics basics', 'Meditation|Fitness training', 'Stress management|Leadership in sport']],
]
export const activities = allClasses.flatMap(group => activityTypes.map(([name, category, credits, topics]) => ({ group, name, category, credits, topics: topics[stage(group)].split('|') })))

// What each course is about, shown on its card.
export const about = {
  'Early English': 'Rhymes, letters and first words through pictures and listening games.',
  'Early Numbers': 'Counting, shapes and first sums using objects children can touch and see.',
  'My World': 'My body, my family, animals and seasons: a first look at the world around us.',
  'English': 'Reading, grammar and writing, built up through stories and everyday language.',
  'English Core': 'Reading, note making, writing skills and literature for senior students.',
  'Hindi': 'Vyakaran, reading and writing in Hindi with stories and poems.',
  'Mathematics': 'Clear explanations and worked examples, with practice after every topic.',
  'Environmental Studies': 'Our surroundings, health and nature, learnt by observing and asking questions.',
  'Computer Basics': 'Getting comfortable with a computer: mouse, keyboard, files and safe use.',
  'Science': 'Ideas in physics, chemistry and biology explained with everyday examples.',
  'Social Science': 'History, geography and civics, connected to the world students live in.',
  'Computer Science': 'How computers work, and how to solve problems with code.',
  'Physics': 'Core physics concepts with derivations, numericals and applications.',
  'Chemistry': 'Structure, bonding and reactions, with problem solving for senior classes.',
  'Accountancy': 'Recording transactions and preparing accounts, step by step.',
  'Business Studies': 'How businesses are organised, managed and marketed.',
  'Economics': 'Statistics, markets and the national economy in plain language.',
  'History': 'Societies, empires and movements, and how historians study them.',
  'Political Science': 'The Constitution, political ideas and world politics.',
  'Geography': 'Landforms, people and economies, with map work.',
  'Programming Fundamentals': 'Write your first programs: variables, loops and small projects.',
  'Web Design Basics': 'Build and style your own web pages with HTML and CSS.',
  'Office Tools': 'Documents and spreadsheets for study and work.',
  'Music': 'Rhythm, voice and melody, with something to perform at the end.',
  'Dance': 'Posture, footwork and expression through folk and classical steps.',
  'Art and Craft': 'Drawing, colour and hands-on craft projects.',
  'Yoga and Sports': 'Stretching, breathing and team games for a healthy body and mind.',
}
export const lessonText = (topic, subject) => `In this lesson: ${topic}.\n\nStart by thinking about what you already know about this topic in ${subject}. Then work through it slowly and note down the new words and ideas.\n\nTry it yourself: explain ${topic.toLowerCase()} in your own words to someone at home, or make a short note or drawing about it.\n\nWhen you are ready, select "Mark complete".`
export const quizzes = {
  Mathematics: ['Which of these is a rational number?', '3/4', 'The square root of 2', 'Solve: x + 7 = 12', '5', '19'],
  Science: ['What is the basic unit of life?', 'The cell', 'The atom', 'Force divided by area gives', 'Pressure', 'Speed'],
  English: ['Choose the passive form of "Ravi wrote a letter".', 'A letter was written by Ravi.', 'Ravi was writing a letter.', 'A formal letter ends with', 'A polite closing and your name', 'A question'],
}

// One subject taught at three levels, each with its own lessons and certificate. Practice is only ever on lab machines set up for it.
const hacking = {
  Beginner: ['Staying safe online', ['What ethical hacking is|Permission and the law', 'Passwords and accounts|Spotting phishing']],
  Intermediate: ['Finding weaknesses in a practice lab', ['How networks talk|Setting up a practice lab', 'Scanning your own lab|Reading the results']],
  Advanced: ['Testing and reporting like a professional', ['Common web weaknesses|Fixing what you find', 'Planning an authorised test|Writing the report']],
}
export const levelled = [...classes(8)(12), 'Diploma'].flatMap(group => Object.entries(hacking).map(([level, [summary, [first, second]]], index) => ({
  group, level, name: `Ethical Hacking: ${level}`, category: 'Computer Science', credits: (index + 1) * 5, topics: [...first.split('|'), ...second.split('|')],
  description: `${level} level. ${summary}, using only systems you are allowed to test.`,
})))
