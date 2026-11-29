window.previousSampleRounds = [
    [
      { name: 'Around Australia', clues: [
        ['This is Australia’s capital city.', 'Canberra'],
        ['Rottnest Island is best known for these small marsupials.', 'Quokkas'],
        ['This river flows through the centre of Perth.', 'Swan River'],
        ['The Twelve Apostles sit off the coast of this state.', 'Victoria'],
        ['This Western Australian town hosted the 1987 America’s Cup defence.', 'Fremantle']
      ] },
      { name: 'On the Menu', clues: [
        ['Guacamole is made mainly from this fruit.', 'Avocado'],
        ['This legume is the base for traditional hummus.', 'Chickpea'],
        ['This Japanese dish is thinly sliced raw seafood served without rice.', 'Sashimi'],
        ['This Italian dessert takes its name from a phrase meaning “pick me up”.', 'Tiramisu'],
        ['Halloumi originated on this Mediterranean island.', 'Cyprus']
      ] },
      { name: 'On Screen', clues: [
        ['Buzz Lightyear and Woody first appeared together in this film.', 'Toy Story'],
        ['This wizard goes to Hogwarts with Ron and Hermione.', 'Harry Potter'],
        ['This animated series follows a family of heelers in Brisbane.', 'Bluey'],
        ['This 1993 film takes place at a theme park filled with cloned dinosaurs.', 'Jurassic Park'],
        ['This director made both Spirited Away and Howl’s Moving Castle.', 'Hayao Miyazaki']
      ] },
      { name: 'Everyday Science', clues: [
        ['This gas makes up the largest share of Earth’s atmosphere.', 'Nitrogen'],
        ['This force keeps the Moon in orbit around Earth.', 'Gravity'],
        ['A pH of seven is described by this word at room temperature.', 'Neutral'],
        ['This part of the eye controls how much light enters by changing the size of the pupil.', 'Iris'],
        ['This scale assigns quartz a hardness of seven.', 'Mohs scale']
      ] },
      { name: 'Play Time', clues: [
        ['In chess, this piece can move in an L shape.', 'Knight'],
        ['A standard set of playing cards contains this many suits.', 'Four'],
        ['This board game awards points for placing letter tiles on a grid.', 'Scrabble'],
        ['In ten-pin bowling, three strikes in a row have this nickname.', 'Turkey'],
        ['The four corners of a classic Monopoly board are Go, Jail, Go to Jail and this space.', 'Free Parking']
      ] }
    ],
    [
      { name: 'Cities & Places', clues: [
        ['The Colosseum is found in this city.', 'Rome'],
        ['This country has a red circle on a white national flag.', 'Japan'],
        ['The Strait of Gibraltar separates Spain from this country.', 'Morocco'],
        ['This country has Pretoria, Cape Town and Bloemfontein as its capitals.', 'South Africa'],
        ['The Danube flows through Vienna, Bratislava, Budapest and this fourth national capital.', 'Belgrade']
      ] },
      { name: 'What’s the Word?', clues: [
        ['A work written by someone about their own life is this.', 'Autobiography'],
        ['“Racecar” is an example of this kind of word.', 'Palindrome'],
        ['A word such as “buzz” that imitates a sound is an example of this.', 'Onomatopoeia'],
        ['In poetry, this word means repeating the same initial sound in nearby words.', 'Alliteration'],
        ['This term describes a word that is formed by rearranging the letters of another word, like “listen” and “silent”.', 'Anagram']
      ] },
      { name: 'Car Talk', clues: [
        ['The “E” on a car’s fuel gauge stands for this.', 'Empty'],
        ['This company makes the MX-5.', 'Mazda'],
        ['This country is home to Hyundai.', 'South Korea'],
        ['A tachometer usually measures this.', 'Engine speed in revolutions per minute (RPM)'],
        ['The flat-six engine configuration is strongly associated with this long-running Porsche model.', '911']
      ] },
      { name: 'The Natural World', clues: [
        ['An octopus has this many arms.', 'Eight'],
        ['This process lets plants convert light energy into chemical energy.', 'Photosynthesis'],
        ['This flightless bird appears on the Australian coat of arms.', 'Emu'],
        ['The largest living animal on Earth belongs to this species.', 'Blue whale'],
        ['A narwhal’s tusk is an elongated example of this body part.', 'A tooth']
      ] },
      { name: 'Worth a Guess', clues: [
        ['This many minutes are in three hours.', '180'],
        ['This is the only even prime number.', 'Two'],
        ['This many hearts are in a standard 52-card deck.', '13'],
        ['A regular dodecahedron has this many faces.', '12'],
        ['This is the sum of the interior angles of a pentagon, in degrees.', '540']
      ] }
    ]
  ];

const categoryLineup = [
  [
    'Anomias Achievements', 'Culinary Crafts', 'Movie Magic',
    'Zero Wheels, Still a Vehicle', 'Is That Makeup or a Paint Colour?'
  ],
  [
    'GeoGuessr Group Edition', 'Gaming Greatness', 'Workplace Woes',
    'One Letter Off', 'Boggle: Seven Letters'
  ]
];

const draftedClues = {
  "One Letter Off": [
    [
      "What you dissolve when you deglaze a pan after searing a steak, and what you change when you switch from Helvetica Regular to Helvetica Bold.",
      "FOND → FONT"
    ],
    [
      "The alignment angle that turns negative when the tops of the wheels tilt inwards, and the player who stays near a spawn point to ambush people as they appear.",
      "CAMBER → CAMPER"
    ],
    [
      "The software with a monkey named Suzanne in its mesh menu, and the kind of chess move an annotator marks “??”.",
      "BLENDER → BLUNDER"
    ],
    [
      "The film craft in which someone walks on gravel in a studio to match an actor’s footsteps, and a purely ornamental building you might find in a landscaped garden.",
      "FOLEY → FOLLY"
    ],
    [
      "A Japanese preparation for lightly battered and deep-fried prawns, and a painting medium that traditionally uses egg yolk to bind the pigment.",
      "TEMPURA → TEMPERA"
    ]
  ],
  "Boggle: Seven Letters": [
    [
      "“Let go, I’ll catch you” is a worrying thing to hear from a colleague, especially when you’re both swinging from bars high above the floor. At the circus, what are you performing on?",
      "TRAPEZE"
    ],
    [
      "The same stranger takes your parking spot three weeks in a row. You’ve never spoken, but in your head they now have a villain origin story. They’re your personal ___.",
      "NEMESIS"
    ],
    [
      "The researchers handed me out alongside the real drug. I look just like it, and some of the people who got me swear I helped. What am I?",
      "PLACEBO"
    ],
    [
      "Your medieval lab has two projects going. One is meant to make cheap metal incredibly valuable. The other is meant to give you an unlimited amount of time to spend the profits. What field are you in?",
      "ALCHEMY"
    ],
    [
      "I am white, with feathery pink frills sticking out of my head. I grew up underwater and kept the frills into adulthood. They look decorative, but I breathe through them. What am I?",
      "AXOLOTL"
    ]
  ]
};

window.sampleGames = {
  rounds: categoryLineup.map(round => round.map(name => ({
    name,
    clues: draftedClues[name] ?? Array.from({ length: 5 }, () =>
      name === 'GeoGuessr Group Edition'
        ? ['Where was this taken?', 'Set the location in Setup & questions.']
        : ['Clue to be written.', 'Set the answer in Setup & questions.'])
  }))),
  family: [
    {"prompt": "Which make of car are you putting forward?", "archive": {"date": "2026-11-22", "dive": 130, "number": 1}, "answers": []},
    {"prompt": "Pick a brand that sells skincare products.", "archive": {"date": "2026-11-03", "dive": 111, "number": 3}, "answers": []},
    {"prompt": "Which airline would you put on the departure board?", "archive": {"date": "2026-08-27", "dive": 43, "number": 2}, "answers": []},
    {"prompt": "Which country’s English name contains the letter P?", "archive": {"date": "2026-11-20", "dive": 128, "number": 1}, "answers": []},
    {"prompt": "Which anime would you pull from the MyAnimeList catalogue?", "archive": {"date": "2026-11-10", "dive": 118, "number": 4}, "answers": []},
    {"prompt": "Which part of human anatomy is normally present just once in one person?", "archive": {"date": "2026-10-21", "dive": 98, "number": 5}, "answers": []},
    {"prompt": "How would you cook or prepare eggs? Give a method or a named preparation.", "archive": {"date": "2026-09-23", "dive": 70, "number": 1}, "answers": []},
    {"prompt": "What named pasta dish would you put on the menu?", "archive": {"date": "2026-10-28", "dive": 105, "number": 1}, "answers": []},
    {"prompt": "Which dance step or move has a name of its own?", "archive": {"date": "2026-11-12", "dive": 120, "number": 5}, "answers": []},
    {"prompt": "Which superhero can take to the air by flying?", "archive": {"date": "2026-11-03", "dive": 111, "number": 2}, "answers": []}
  ],
  gauntlet: [
    ['What is the capital of New Zealand?', 'Wellington'],
    ['How many players from one team are on the court at the start of a standard basketball game?', 'Five'],
    ['What is the chemical symbol for potassium?', 'K'],
    ['Which board game uses the clues “person”, “room” and “weapon”?', 'Cluedo (Clue)'],
    ['Which planet has a day longer than its year?', 'Venus (one full rotation takes longer than its orbit)'],
    ['How many sides does a heptagon have?', 'Seven'],
    ['Which ocean separates Australia’s west coast from Africa?', 'Indian Ocean']
  ]
};

window.previousSampleFamily = [
  "Name something people forget to pack for a weekend away.",
  "Name something people put on toast.",
  "Name a reason someone might be late to a party.",
  "Name something you’d find in the boot of a car.",
  "Name something people buy at the cinema.",
  "Name something you take to the beach.",
  "Name something that makes a dog excited.",
  "Name something people do while waiting for the kettle to boil.",
  "Name a chore people put off until the weekend.",
  "Name something people check before leaving the house."
];

window.estimationQuestions = {
  opening: {
    prompt: 'About how many standard 375 mL cans of water would it take to fill a 25-metre swimming pool?',
    target: 1333333,
    explanation: 'Assume the pool is 12.5 metres wide and 1.6 metres deep on average. That gives 500,000 litres. Divide by 0.375 litres per can and round to the nearest whole can.'
  },
  ties: [
    { prompt: 'You’re paving a 5 km footpath in one row. If each tile is 12 cm long and there are no gaps, about how many tiles do you need?', target: 41667, explanation: '5 km is 500,000 cm. Divide by 12 cm and round to the nearest whole tile.' },
    { prompt: 'A city has 2.1 million people. If each person uses a metre of dental floss a week, how many kilometres of floss would they use in 52 weeks?', target: 109200, explanation: '2,100,000 × 52 metres gives 109,200,000 metres, or 109,200 km.' },
    { prompt: 'If each person in a crowd of 57,500 finishes a 600 mL bottle of water at a game, how many litres do they drink altogether?', target: 34500, explanation: '57,500 × 0.6 litres gives 34,500 litres.' },
    { prompt: 'A jar holds 290 jelly beans. About how many jars would you need for two million jelly beans? Round to the nearest whole jar.', target: 6897, explanation: '2,000,000 ÷ 290 is about 6,896.55, so the benchmark is 6,897 jars.' },
    { prompt: 'A pedestrian bridge carries an average of 840 people an hour for 14 hours a day. How many crossings would it see in a 31-day month?', target: 364560, explanation: '840 × 14 × 31 gives 364,560 crossings.' },
    { prompt: 'A stack of 200 cards is 6.4 cm high. How many cards would make a 324-metre tower?', target: 1012500, explanation: 'Each card is 0.032 cm thick. Divide 32,400 cm by 0.032 cm for 1,012,500 cards.' },
    { prompt: 'How many seconds are in 19 days, 7 hours and 40 minutes?', target: 1669200, explanation: '19 × 86,400 + 7 × 3,600 + 40 × 60 gives 1,669,200 seconds.' }
  ]
};
