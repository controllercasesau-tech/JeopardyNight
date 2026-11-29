(() => {
  const titles = ['Jeopardy', 'Jeopardy', 'Family Krillion', 'The Gauntlet'];
  const stages = ['Jeopardy Round 1', 'Jeopardy Round 2', 'Family Krillion', 'The Gauntlet'];
  const bonusFor = (content, round) => content.bonus?.[round] ?? [[2, 2], [3, 3]][round];
  const clone = value => JSON.parse(JSON.stringify(value));
  const value = (round, row) => (round + 1) * (row + 1) * 100;
  const gauntletNames = ['Flash Memory', 'Say It, Show It', 'Riddle Duel', 'Same Brain', 'Last Word'];
  const photoId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/u.test(value) ? value : null;
  const starterRiddles = [
    ['What job title contains three pairs of doubled letters in a row?', 'Bookkeeper', 'The pairs are OO, KK and EE.'],
    ['Five people sit in a row. Zoe sits at one end. Luca sits immediately left of Mina. There’s exactly one seat between Aria and Zoe. Sam sits somewhere to Mina’s right. Who sits at the other end from Zoe?', 'Luca', 'Aria is in the middle. The only order that leaves room for Sam is Luca, Mina, Aria, Sam, Zoe.'],
    ['Three jars hold red lollies only, blue lollies only, and a mix. They’re labelled RED, BLUE and MIXED. Every label is wrong. Which jar do you draw one lolly from to identify all three, and why?', 'The jar labelled MIXED', 'It must contain just one colour. The lolly identifies that jar, and the other two labels are forced because both are wrong.']
  ];
  const oldStarterCode = [
    ['How many different letters are in the word BANANA?', '3', 'B, A and N.'],
    ['Turn this digit upside down and it becomes bigger by three.', '6', 'Turn 6 upside down and you get 9.'],
    ['Double me or square me and you get the same number. I’m greater than zero.', '2', 'Both 2 + 2 and 2 × 2 equal 4.']
  ];

  function upgradeGauntletChallenges(config) {
    if (!config) return defaultGauntlet();
    if (config.riddles) return config;
    const { code, ...challenges } = config;
    const riddles = Array.isArray(code) ? code.map((riddle, index) =>
      JSON.stringify(riddle) === JSON.stringify(oldStarterCode[index]) ? clone(starterRiddles[index]) : riddle) : clone(starterRiddles);
    return { ...challenges, riddles };
  }

  function defaultGauntlet() {
    return {
      memory: Array.from({ length: 3 }, () => ({ photo: null, questions: Array.from({ length: 3 }, () => ['', '']) })),
      charades: [
        { mode: 'say', decks: [
          ['Airport security tray', 'Air fryer', 'Car wash', 'Bubble tea', 'Emergency exit', 'Rice cooker', 'Receipt', 'Doorbell', 'Wrong number', 'Roller coaster'],
          ['Hotel key card', 'Microwave', 'Drive-through', 'Iced coffee', 'Boarding pass', 'Toaster', 'Shopping list', 'Alarm clock', 'Missed call', 'Water slide']
        ] },
        { mode: 'show', decks: [
          ['Pushing a trolley with one dodgy wheel', 'Opening a bag of chips quietly', 'Stepping on Lego', 'Blowing on a hot pie', 'Trying on shoes', 'Losing an umbrella in the wind', 'Dropping your phone on your face', 'A dog chasing its tail', 'Missing the bus', 'A robot running out of battery'],
          ['Dragging a suitcase with a broken wheel', 'Sneaking the last biscuit', 'Walking on hot sand', 'Eating ice cream too fast', 'Trying on tight jeans', 'Putting on a fitted sheet', 'Taking a selfie in the wind', 'A cat knocking over a glass', 'Chasing a runaway hat', 'A phone on one percent']
        ] },
        { mode: 'show', decks: [
          ['Fighting a doona cover', 'Parallel parking', 'Carrying too many grocery bags', 'Trying to kill a mosquito', 'Looking for glasses on your head', 'Sneaking in late', 'Bowling a gutter ball', 'A chicken crossing the road', 'Stirring bubble tea', 'Opening a stuck jar'],
          ['Folding a camping chair', 'Reversing a trailer', 'Balancing too many plates', 'Swatting a fly', 'Looking for a phone in your hand', 'Getting caught in the rain', 'Missing an easy putt', 'A penguin slipping on ice', 'Drinking through a tiny straw', 'Shaking a ketchup bottle']
        ] }
      ],
      riddles: clone(starterRiddles),
      sameBrain: ['The first thing you’d nick from a fancy hotel room.', 'The one condiment you’d save if all the others had to go.', 'The first thing you’d pack for a day at the beach.', 'The snack you’d buy at a servo on a road trip.'],
      lastWord: ['Things with a handle that fit in a backpack.', 'Things that can melt.', 'Things you can open with one hand.']
    };
  }

  function newGauntlet(index = 0) {
    return { index, step: 0, phase: 'ready', points: [0, 0], turn: 0 };
  }

  function memoryReady(item) {
    return Boolean(item.photo && item.questions.every(([prompt, answer]) => prompt.trim() && answer.trim()));
  }

  function finishChallenge(game) {
    const round = game.gauntletPlay;
    const [a, b] = round.points;
    round.winner = a === b ? null : game.active[a > b ? 0 : 1];
    if (round.winner !== null) game.scores[round.winner] += 1;
    round.phase = 'complete';
    delete round.deadline;
  }

  function playGauntlet(game, action, input, now = Date.now()) {
    const round = game.gauntletPlay;
    if (game.stage !== 3 || !round || game.estimate) return false;
    const { index, phase, step, turn } = round;
    const config = game.content.gauntletChallenges;
    if (action === 'start' && phase === 'ready') {
      if (index === 0) {
        if (!memoryReady(config.memory[step])) return false;
        Object.assign(round, { phase: 'viewing', deadline: now + 12000 });
      } else {
        round.phase = 'play';
        if (index === 1) Object.assign(round, { card: 0, deadline: now + 30000 });
        if (index === 2) round.tried = [];
        if (index === 4) Object.assign(round, { turn: step % 2, rotation: 0, deadline: now + 5000 });
      }
      return true;
    }
    if (action === 'expire' && round.deadline != null && now >= round.deadline) {
      if (phase === 'viewing' && now < round.deadline + 30000) {
        round.phase = 'answering';
        round.deadline += 30000;
      } else {
        round.phase = index === 0 ? 'scoring' : index === 1 ? 'review' : 'expired';
        delete round.deadline;
      }
      return true;
    }
    if (action === 'next' && phase === 'complete' && index < gauntletNames.length - 1) {
      game.gauntletPlay = newGauntlet(index + 1);
      return true;
    }
    if (index === 0 && action === 'score' && phase === 'scoring') {
      if (!Array.isArray(input) || input.length !== 2 || input.some(score => !Number.isInteger(score) || score < 0 || score > 3)) return false;
      round.points = round.points.map((score, team) => score + input[team]);
      round.phase = 'review';
      return true;
    }
    if (index === 1 && phase === 'play' && (action === 'correct' || action === 'pass')) {
      if (now >= round.deadline) return false;
      if (action === 'correct') round.points[turn] += 1;
      round.card += 1;
      if (round.card >= config.charades[step].decks[turn].length) {
        delete round.deadline;
        round.phase = 'review';
      }
      return true;
    }
    if (index === 2 && phase === 'play' && ['riddle-correct', 'riddle-incorrect', 'riddle-reveal'].includes(action)) {
      if (action !== 'riddle-reveal') {
        if (![0, 1].includes(input) || round.tried.includes(input)) return false;
        if (action === 'riddle-correct') round.points[input] += 1;
        else {
          round.tried.push(input);
          if (round.tried.length < 2) return true;
        }
      }
      round.phase = 'review';
      return true;
    }
    if (index === 3 && action === 'match' && phase === 'play') {
      if (!Array.isArray(input) || input.length !== 2 || input.some(match => typeof match !== 'boolean')) return false;
      round.points = round.points.map((score, team) => score + Number(input[team]));
      round.phase = 'review';
      return true;
    }
    if (index === 4 && ['play', 'expired'].includes(phase)) {
      if (action === 'pass-turn') {
        Object.assign(round, { turn: 1 - turn, rotation: round.rotation + 1, phase: 'play', deadline: now + 5000 });
        return true;
      }
      if (action === 'lose-turn') {
        round.points[1 - turn] += 1;
        round.heatWinner = game.active[1 - turn];
        round.phase = 'review';
        delete round.deadline;
        return true;
      }
    }
    if (action !== 'continue' || phase !== 'review') return false;
    if (index === 1 && turn === 0) {
      round.turn = 1;
      round.phase = 'ready';
      return true;
    }
    const playSpare = index === 3 && step === 2 && round.points[0] === round.points[1];
    if ((step >= 2 && !playSpare) || (index === 4 && round.points.includes(2))) {
      finishChallenge(game);
    } else {
      Object.assign(round, { step: step + 1, phase: 'ready', turn: 0 });
    }
    return true;
  }

  function gauntletAudience(game) {
    const { index, step, phase, points, turn, deadline, winner, heatWinner } = game.gauntletPlay;
    const config = game.content.gauntletChallenges;
    const round = { index, step, phase, points, deadline, winner, heatWinner, team: game.active[turn] };
    if (index === 0) {
      const item = config.memory[step];
      round.ready = memoryReady(item);
      if (['viewing', 'review'].includes(phase)) round.photo = item.photo;
      if (['answering', 'scoring', 'review'].includes(phase)) {
        round.questions = phase === 'review' ? item.questions : item.questions.map(([prompt]) => [prompt]);
      }
    }
    if (index === 1) {
      round.mode = config.charades[step].mode;
      if (phase === 'play') round.prompt = config.charades[step].decks[turn][game.gauntletPlay.card];
    }
    if (index === 2 && ['play', 'review'].includes(phase)) {
      const riddle = config.riddles[step];
      round.questions = [phase === 'review' ? riddle : [riddle[0]]];
    }
    if (index === 3 && ['play', 'review'].includes(phase)) round.prompt = config.sameBrain[step];
    if (index === 4 && phase !== 'ready') {
      round.prompt = config.lastWord[step];
      round.speaker = Math.floor(game.gauntletPlay.rotation / 2) % 2 + 1;
      if (phase === 'review' || phase === 'complete') round.team = heatWinner;
    }
    return round;
  }

  function newGame(content, names, penalty = true) {
    return {
      stage: 0,
      welcome: true,
      reaping: null,
      roster: null,
      estimate: null,
      estimateCursor: 0,
      openingTeam: null,
      boardControl: null,
      elimination: null,
      openingOrder: null,
      familyDeadline: null,
      gauntletPlay: null,
      teams: names.map((name, id) => ({ id, name })),
      scores: [0, 0, 0, 0],
      active: names.map((_, index) => index),
      results: [],
      used: [],
      clue: null,
      current: 0,
      selected: null,
      showAnswer: false,
      tried: [],
      familyEntries: null,
      presented: false,
      judged: false,
      content,
      penalty,
      callsUsed: [],
      phone: null
    };
  }

  function clearPrompt(game) {
    Object.assign(game, {
      clue: null, selected: null, showAnswer: false, tried: [],
      familyEntries: null, familyDeadline: null, presented: false, judged: false
    });
  }

  function selectClue(game, column, row) {
    const key = `${column}-${row}`;
    if (game.stage > 1 || game.welcome || game.estimate || game.elimination || game.clue || game.used.includes(key)) return false;
    const [bonusColumn, bonusRow] = bonusFor(game.content, game.stage);
    const bonus = column === bonusColumn && row === bonusRow;
    game.clue = { column, row, key, value: value(game.stage, row), bonus };
    return true;
  }

  function closeClue(game) {
    if (!game.clue) return false;
    game.used.push(game.clue.key);
    clearPrompt(game);
    return true;
  }

  function selectTeam(game, id) {
    if (game.gauntletPlay || game.clue?.bonus || !game.active.includes(id) || game.tried.includes(id) || game.judged || game.showAnswer || game.stage === 2) return false;
    if (game.stage < 2 ? !game.clue : !game.presented) return false;
    game.selected = game.selected === id ? null : id;
    return true;
  }

  function judge(game, correct) {
    if ((game.clue?.bonus && game.clue.wager === undefined) || game.selected === null || game.judged || game.showAnswer) return false;
    const id = game.selected;
    const points = game.clue?.wager ?? game.clue?.value ?? 1;
    if (correct) {
      game.scores[id] += points;
      if (game.stage < 2) game.boardControl = id;
      game.judged = true;
      game.showAnswer = true;
    } else if (game.clue?.bonus) {
      game.scores[id] -= points;
      game.judged = true;
      game.showAnswer = true;
    } else {
      if (game.stage < 2 && game.penalty) game.scores[id] -= points;
      game.tried.push(id);
      game.selected = null;
    }
    return true;
  }

  const rarityPoints = [0, 10, 15, 30, 60, 85, 100];
  const answerKey = text => text.trim().normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/\s+/gu, ' ');

  function parseAnswerSheet(text) {
    const answers = new Map();
    for (const line of text.split(/\r?\n/u)) {
      const match = line.match(/^(.+?)\s+[—–]\s+.+?\s+\((\d+)\)\s*$/u);
      if (!match || !rarityPoints.slice(1).includes(Number(match[2]))) continue;
      const key = answerKey(match[1]);
      if (!answers.has(key)) answers.set(key, Number(match[2]));
    }
    return answers;
  }

  function familyPointOptions(question) {
    return [...new Set([...rarityPoints, ...(question.answers ?? []).map(([, points]) => points)])].sort((a, b) => a - b);
  }

  function familyRemaining(game, now = Date.now()) {
    return Math.max(0, (game.familyDeadline ?? 0) - now);
  }

  function presentPrompt(game, now = Date.now()) {
    if (game.stage < 2 || game.stage > 3 || game.presented || game.estimate || game.phone || game.gauntletPlay) return false;
    game.presented = true;
    if (game.stage === 2) game.familyDeadline = now + 30000;
    return true;
  }

  function endFamilyTimer(game, now = Date.now()) {
    if (game.stage !== 2 || !game.presented || game.familyEntries || game.phone || !familyRemaining(game, now)) return false;
    game.familyDeadline = now;
    return true;
  }

  function scoreFamily(game, entries, now = Date.now()) {
    if (game.stage !== 2 || game.phone || familyRemaining(game, now) || !game.presented || game.familyEntries || entries.length !== game.active.length) return false;
    const allowed = familyPointOptions(game.content.family[game.current]);
    const byAnswer = new Map();
    for (const { answer, points } of entries) {
      if (typeof answer !== 'string' || answer.length > 160 || !allowed.includes(points) || (!answer.trim() && points)) return false;
      const key = answerKey(answer);
      if (byAnswer.has(key) && byAnswer.get(key) !== points) return false;
      byAnswer.set(key, points);
    }
    game.familyEntries = entries.map(({ answer, points }, index) => {
      const id = game.active[index];
      game.scores[id] += points;
      return { id, answer: answer.trim(), points };
    });
    return true;
  }

  function nextPrompt(game) {
    if (game.gauntletPlay) return false;
    const prompts = game.stage === 2 ? game.content.family : game.content.gauntlet;
    if (game.stage < 2 || game.stage > 3 || !game.presented || (game.stage === 2 && !game.familyEntries) || game.current >= prompts.length - 1) return false;
    game.current += 1;
    clearPrompt(game);
    return true;
  }

  const ranks = game => [...game.active].sort((a, b) => game.scores[b] - game.scores[a] || a - b);

  function startReaping(game) {
    if (game.stage !== 0 || !game.welcome || game.reaping || game.estimate) return false;
    game.reaping = { plan: null, shown: 0 };
    return true;
  }

  function prepareReaping(game, input, random = Math.random) {
    if (!game.reaping || game.reaping.plan) return false;
    const female = input.female.map(name => name.trim()).filter(Boolean);
    const male = input.male.map(name => name.trim()).filter(Boolean);
    const players = [...female, ...male];
    if (players.length < 1 || players.length > 8) throw new Error('Enter between 1 and 8 players across the two pools.');
    if (players.some(name => name.length > 32)) throw new Error('Use player names up to 32 characters.');
    if (new Set(players.map(name => name.toLocaleLowerCase())).size !== players.length) {
      throw new Error('Use distinct player names. Add an initial if two players share a name.');
    }
    function shuffled(names) {
      const copy = [...names];
      for (let index = copy.length - 1; index > 0; index--) {
        const swapWith = Math.floor(random() * (index + 1));
        [copy[index], copy[swapWith]] = [copy[swapWith], copy[index]];
      }
      return copy;
    }
    const women = shuffled(female);
    const men = shuffled(male);
    const plan = [];
    while (women.length && men.length) plan.push([women.pop(), men.pop()]);
    const remaining = women.length ? women : men;
    while (remaining.length) plan.push(remaining.splice(0, 2));
    game.roster = { female, male };
    game.reaping.plan = plan;
    return true;
  }

  function revealTeam(game) {
    const draw = game.reaping;
    if (!draw?.plan || draw.shown >= draw.plan.length) return false;
    draw.shown += 1;
    if (draw.shown === draw.plan.length) {
      game.teams = draw.plan.map((members, id) => {
        const name = members.join(' & ');
        return { id, name: name.length <= 32 ? name : 'Team ' + (id + 1), members };
      });
      game.active = game.teams.map(team => team.id);
      game.scores = [0, 0, 0, 0];
    }
    return true;
  }

  function hasElimination(game) {
    return (game.stage === 1 && game.active.length > 3) || (game.stage === 2 && game.active.length > 2);
  }

  function stageReady(game) {
    return game.stage < 4 && !game.clue && !game.phone && !game.welcome && !game.elimination &&
      (game.stage !== 3 || !game.gauntletPlay || gauntletComplete(game)) &&
      (game.stage !== 2 || (game.current === game.content.family.length - 1 && Boolean(game.familyEntries)));
  }

  function gauntletComplete(game) {
    return game.gauntletPlay?.index === gauntletNames.length - 1 && game.gauntletPlay.phase === 'complete';
  }

  function cutoffTeams(game) {
    if ((!hasElimination(game) && game.stage !== 3) || !stageReady(game) || game.estimate) return [];
    const scores = game.active.map(id => game.scores[id]);
    const cutoff = game.stage === 3 ? Math.max(...scores) : Math.min(...scores);
    return game.active.filter(id => game.scores[id] === cutoff);
  }

  function startEstimate(game, questions) {
    if (game.estimate || game.phone || game.clue) return false;
    const opening = game.stage === 0 && game.welcome;
    if (opening && (!game.reaping?.plan || game.reaping.shown !== game.reaping.plan.length)) return false;
    const teams = opening ? [...game.active] : cutoffTeams(game);
    if (teams.length < (opening ? 1 : 2)) return false;
    const purpose = opening ? 'opening' : game.stage === 3 ? 'winner' : 'elimination';
    const question = opening ? questions.opening : questions.ties[(game.estimateCursor ?? 0) % questions.ties.length];
    game.estimate = { purpose, teams, ...question, result: null };
    if (opening) game.estimate.openingGroups = [teams];
    else game.estimateCursor = (game.estimateCursor ?? 0) + 1;
    return true;
  }

  function revealEstimate(game, guesses) {
    const estimate = game.estimate;
    if (!estimate || estimate.result || guesses.length !== estimate.teams.length ||
        guesses.some(guess => !Number.isSafeInteger(guess) || guess < 0)) return false;
    const rows = estimate.teams.map((id,index) => ({ id, guess: guesses[index], distance: Math.abs(guesses[index] - estimate.target) }));
    rows.sort((left,right) => left.distance - right.distance);
    if (estimate.purpose === 'opening') {
      const sortedGroups = [];
      rows.forEach((row,index) => {
        if (index === 0 || rows[index - 1].distance !== row.distance) sortedGroups.push([]);
        sortedGroups.at(-1).push(row.id);
      });
      const openingGroups = [...estimate.openingGroups];
      openingGroups.splice(openingGroups.findIndex(group => group[0] === estimate.teams[0]), 1, ...sortedGroups);
      estimate.result = {
        rows, openingGroups, deciding: openingGroups.find(group => group.length > 1) ?? []
      };
    } else {
      const boundary = estimate.purpose === 'elimination' ? rows.at(-1).distance : rows[0].distance;
      estimate.result = { rows, deciding: rows.filter(row => row.distance === boundary).map(row => row.id) };
    }
    return true;
  }

  function continueEstimate(game, questions) {
    const estimate = game.estimate;
    if (!estimate?.result) return false;
    const contenders = estimate.result.deciding;
    if (contenders.length > 1) {
      const index = game.estimateCursor ?? 0;
      game.estimate = { purpose: estimate.purpose, teams: contenders, ...questions.ties[index % questions.ties.length], result: null };
      if (estimate.purpose === 'opening') game.estimate.openingGroups = estimate.result.openingGroups;
      game.estimateCursor = index + 1;
      return true;
    }
    game.estimate = null;
    if (estimate.purpose === 'opening') {
      game.openingOrder = estimate.result.openingGroups.flat();
      game.openingTeam = game.openingOrder[0];
      game.boardControl = game.openingTeam;
      game.welcome = false;
      game.reaping = null;
      return true;
    }
    return requestAdvance(game, contenders[0]);
  }

  function requestAdvance(game, chosen) {
    if (!stageReady(game) || game.estimate) return false;
    if (game.stage === 3 && game.gauntletPlay && game.scores[chosen] !== Math.max(...game.active.map(id => game.scores[id]))) return false;
    if (!hasElimination(game)) return advance(game, chosen);
    if (!game.active.includes(chosen)) return false;
    game.elimination = { chosen, revealed: false };
    return true;
  }

  function revealElimination(game) {
    if (!game.elimination || game.elimination.revealed) return false;
    game.elimination.revealed = true;
    return true;
  }

  function continueElimination(game) {
    if (!game.elimination?.revealed) return false;
    const result = game.elimination;
    game.elimination = null;
    if (advance(game, result.chosen)) return true;
    game.elimination = result;
    return false;
  }

  function advance(game, chosen) {
    if (!stageReady(game) || game.estimate) return false;
    const eliminating = hasElimination(game);
    if ((eliminating || game.stage === 3) && !game.active.includes(chosen)) return false;
    if (game.stage > 0) {
      game.results.push({
        title: game.stage === 1 ? 'Jeopardy' : titles[game.stage],
        scores: ranks(game).map(id => ({ id, score: game.scores[id] })),
        ...(game.stage === 3 ? { winner: chosen } : eliminating ? { eliminated: chosen } : {})
      });
      if (eliminating) game.active = game.active.filter(id => id !== chosen);
    }
    game.stage += 1;
    game.current = 0;
    game.used = [];
    if (game.stage === 2 || game.stage === 3) game.scores = [0, 0, 0, 0];
    if (game.stage === 3 && game.active.length === 2 && game.content.gauntletChallenges) game.gauntletPlay = newGauntlet();
    if (game.stage === 4) game.gauntletPlay = null;
    clearPrompt(game);
    return true;
  }

  function audience(game) {
    const { stage, active, selected, clue, current, presented, showAnswer } = game;
    const view = {
      stage, selected, phone: game.phone ? { ...game.phone, name: game.teams[game.phone.team].name } : null,
      teams: active.map(id => ({ ...game.teams[id], score: game.scores[id] }))
    };
    if (game.elimination) {
      const scores = ranks(game).map(id => ({ ...game.teams[id], score: game.scores[id] }));
      view.elimination = {
        round: stage === 1 ? 'Jeopardy' : titles[stage],
        next: titles[stage + 1],
        scores,
        ...(game.elimination.revealed ? { eliminated: game.elimination.chosen } : {})
      };
      return view;
    }
    if (game.estimate) {
      const { purpose, teams, prompt, target, explanation, result } = game.estimate;
      view.estimate = { purpose, teams, prompt };
      if (result) Object.assign(view.estimate, { target, explanation, ...result });
      return view;
    }
    if (stage === 0 && game.reaping) {
      const { plan, shown } = game.reaping;
      view.reaping = {
        total: plan?.length ?? 0,
        drawn: plan?.slice(0, shown).map((members,id) => ({ id, members })) ?? []
      };
      return view;
    }
    if (stage === 0 && game.welcome) {
      view.welcome = true;
      return view;
    }
    if (stage < 2) {
      const picker = game.boardControl ?? game.openingTeam;
      if (!clue && picker != null && game.teams[picker]) {
        view.picker = game.teams[picker].name;
        if (stage === 0 && !game.used.length && picker === game.openingTeam) view.openingTeam = view.picker;
      }
      view.board = { categories: game.content.rounds[stage].map(category => category.name), used: [...game.used] };
      if (clue?.bonus && clue.wager === undefined) {
        view.bonusPending = true;
      } else if (clue) {
        const [question, answer, cluePhoto, answerPhoto] = game.content.rounds[stage][clue.column].clues[clue.row];
        view.question = { label: game.content.rounds[stage][clue.column].name, value: clue.wager ?? clue.value, bonus: clue.bonus, text: question, photo: showAnswer ? (answerPhoto ?? cluePhoto) : cluePhoto, answer: showAnswer ? answer : '' };
      }
    } else if (stage === 2) {
      const { prompt } = game.content.family[current];
      view.position = current + 1;
      view.total = game.content.family.length;
      if (presented) view.family = { prompt, entries: game.familyEntries ?? null, deadline: game.familyDeadline ?? null };
    } else if (stage === 3) {
      if (game.gauntletPlay) {
        view.gauntlet = gauntletAudience(game);
        return view;
      }
      view.position = current + 1;
      view.total = game.content.gauntlet.length;
      if (presented) {
        const [question, answer, cluePhoto, answerPhoto] = game.content.gauntlet[current];
        view.question = { text: question, photo: showAnswer ? (answerPhoto ?? cluePhoto) : cluePhoto, answer: showAnswer ? answer : '' };
      }
    } else {
      const result = game.results.at(-1);
      view.winner = game.teams[result.winner].name;
      view.results = game.results.map(item => ({ title: item.title, teams: item.scores.map(({ id, score }) => ({ ...game.teams[id], score })) }));
      view.placements = [
        result.winner,
        ...result.scores.filter(team => team.id !== result.winner).map(team => team.id),
        ...game.results.slice(0, -1).reverse().flatMap(item => item.eliminated == null ? [] : [item.eliminated])
      ].map(id => game.teams[id]);
    }
    return view;
  }

  function normalizeContent(data) {
    const requiredText = (input, label, limit = 280) => {
      if (typeof input !== 'string' || !input.trim() || input.trim().length > limit) throw new Error(label + ' must have 1–' + limit + ' characters.');
      return input.trim();
    };
    const requiredList = (input, min, max, label) => {
      if (!Array.isArray(input) || input.length < min || input.length > max) throw new Error(label + ' has an invalid number of entries.');
      return input;
    };
    const pair = (item, label) => {
      const question = requiredText(item?.[0], label + ' question');
      const answer = requiredText(item?.[1], label + ' answer', 160);
      const cluePhoto = photoId(item?.[2]);
      const answerPhoto = photoId(item?.[3]);
      if (answerPhoto) return [question, answer, cluePhoto, answerPhoto];
      if (cluePhoto) return [question, answer, cluePhoto];
      return [question, answer];
    };
    const fixed = (input, count, label) => requiredList(input, count, count, label);
    const optionalText = (value, label, limit) => typeof value === 'string' && !value.trim() ? '' : requiredText(value, label, limit);
    const challenges = upgradeGauntletChallenges(data?.gauntletChallenges);
    const gauntletChallenges = {
      memory: fixed(challenges.memory, 3, 'Flash Memory').map(item => ({
        photo: photoId(item?.photo),
        questions: fixed(item?.questions, 3, 'Flash Memory questions').map(([prompt, answer]) => [
          optionalText(prompt, 'Memory question', 160), optionalText(answer, 'Memory answer', 160)
        ])
      })),
      charades: fixed(challenges.charades, 3, 'Say It, Show It').map(heat => {
        if (!['say', 'show'].includes(heat?.mode)) throw new Error('Choose Say It or Show It for each heat.');
        return { mode: heat.mode, decks: fixed(heat.decks, 2, 'Charades packs').map(deck =>
          requiredList(deck, 1, 60, 'Each charades pack').map(prompt => requiredText(prompt, 'Charades prompt', 100))) };
      }),
      riddles: fixed(challenges.riddles, 3, 'Riddle Duel').map(([prompt, answer, explanation]) => [
        requiredText(prompt, 'Riddle', 280), requiredText(answer, 'Riddle answer', 160), optionalText(explanation ?? '', 'Riddle explanation', 160)
      ]),
      sameBrain: fixed(challenges.sameBrain, 4, 'Same Brain').map(prompt => requiredText(prompt, 'Same Brain prompt', 160)),
      lastWord: fixed(challenges.lastWord, 3, 'Last Word').map(prompt => requiredText(prompt, 'Last Word category', 160))
    };
    return {
      rounds: requiredList(data?.rounds, 2, 2, 'Jeopardy').map((round, index) =>
        requiredList(round, 5, 5, 'Round ' + (index + 1)).map(category => ({
          name: requiredText(category?.name, 'Category name', 34),
          clues: requiredList(category.clues, 5, 5, category.name).map((item, row) => pair(item, category.name + ' / ' + (row + 1)))
        }))
      ),
      bonus: requiredList(data.bonus ?? [bonusFor({}, 0), bonusFor({}, 1)], 2, 2, 'Bonus clues').map((entry, round) => {
        if (!Array.isArray(entry) || entry.length !== 2 || entry.some(index => !Number.isInteger(index) || index < 0 || index > 4)) {
          throw new Error('Round ' + (round + 1) + ' bonus must have a category and clue index from 0 to 4.');
        }
        return [...entry];
      }),
      family: requiredList(data?.family, 10, 10, 'Family Krillion').map((item, index) => {
        const question = {
          prompt: requiredText(item?.prompt, 'Family Krillion question ' + (index + 1)),
          answers: requiredList(item.answers ?? [], 0, 999, 'Host answer key').map(([answer, points]) => {
            if (!Number.isInteger(points) || points < 1 || points > 999) throw new Error('Answer points must be a whole number between 1 and 999.');
            return [requiredText(answer, 'Answer', 160), points];
          })
        };
        if (item.archive) {
          const { date, dive, number } = item.archive;
          if (!/^\d{4}-\d{2}-\d{2}$/u.test(date) || !Number.isInteger(dive) || dive < 1 || !Number.isInteger(number) || number < 1 || number > 7) {
            throw new Error('Invalid Family Krillion archive reference.');
          }
          question.archive = { date, dive, number };
        }
        return question;
      }),
      gauntlet: requiredList(data?.gauntlet, 5, 8, 'Gauntlet spare questions').map((item, index) => pair(item, 'Gauntlet question ' + (index + 1))),
      gauntletChallenges
    };
  }

  function wager(game, team, points) {
    if (!game.clue?.bonus || game.clue.wager !== undefined || !game.active.includes(team) ||
        !Number.isInteger(points) || points < 0 || points > Math.max(0, game.scores[team])) return false;
    game.clue.wager = points;
    game.selected = team;
    return true;
  }

  function startCall(game, team, now = Date.now()) {
    game.callsUsed ??= [];
    if (game.stage > 1 || game.welcome || game.estimate || game.phone || !game.active.includes(team) || game.callsUsed.includes(team)) return false;
    game.callsUsed.push(team);
    game.phone = { team, ends: now + 60000 };
    return true;
  }

  function endCall(game) {
    if (!game.phone) return false;
    game.phone = null;
    return true;
  }

  const api = { startReaping, prepareReaping, revealTeam, hasElimination, bonusFor, wager, startCall, endCall, startEstimate, revealEstimate, continueEstimate,
    cutoffTeams, requestAdvance, revealElimination, continueElimination, presentPrompt, endFamilyTimer, familyRemaining, titles, stages, clone, value, newGame, selectClue, closeClue, selectTeam, judge, scoreFamily, familyPointOptions, answerKey, parseAnswerSheet, nextPrompt, ranks, advance, audience, normalizeContent,
    gauntletNames, upgradeGauntletChallenges, newGauntlet, playGauntlet, gauntletComplete };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Games = api;
})();
