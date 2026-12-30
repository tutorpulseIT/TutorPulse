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
