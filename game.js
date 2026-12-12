(() => {
  const titles = ['Jeopardy', 'Jeopardy', 'Family Krillion', 'The Gauntlet'];
  const stages = ['Jeopardy Round 1', 'Jeopardy Round 2', 'Family Krillion', 'The Gauntlet'];
  const bonusFor = (content, round) => content.bonus?.[round] ?? [[2, 2], [3, 3]][round];
  const clone = value => JSON.parse(JSON.stringify(value));
  const value = (round, row) => (round + 1) * (row + 1) * 100;
  const gauntletNames = ['Flash Memory', 'Same Brain', 'Last Word'];
  const sameBrainAttempts = 3;
  const photoId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/u.test(value) ? value : null;

  function upgradeGauntletChallenges(config) {
    if (!config) return defaultGauntlet();
    const { memory, sameBrain, lastWord } = config;
    return { memory, sameBrain, lastWord };
  }

  function defaultGauntlet() {
    return {
      memory: Array.from({ length: 3 }, () => ({ photo: null, questions: Array.from({ length: 3 }, () => ['', '']) })),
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

  function scoreSameBrain(round, action, team, now) {
    const clockEnded = round.phase === 'expired';
    if (action === 'finish-prompt' && clockEnded) {
      round.phase = 'review';
      return true;
    }
    if (!['match', 'miss'].includes(action) || ![0, 1].includes(team) ||
        round.matched[team] || round.attempts[team] >= sameBrainAttempts ||
        (clockEnded ? action !== 'match' : now >= round.deadline)) return false;

    round.attempts[team] += 1;
    if (action === 'match') {
      round.matched[team] = true;
      round.points[team] += 1;
    }
    if (round.matched.every((matched, i) => matched || round.attempts[i] === sameBrainAttempts)) {
      round.phase = 'review';
      delete round.deadline;
    }
    return true;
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
        if (index === 1) Object.assign(round, { attempts: [0, 0], matched: [false, false], deadline: now + 30000 });
        if (index === 2) Object.assign(round, { turn: step % 2, rotation: 0, deadline: now + 5000 });
      }
      return true;
    }
    if (action === 'expire' && round.deadline != null && now >= round.deadline) {
      if (phase === 'viewing' && now < round.deadline + 30000) {
        round.phase = 'answering';
        round.deadline += 30000;
      } else {
        round.phase = index === 0 ? 'scoring' : 'expired';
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
    if (index === 1 && ['play', 'expired'].includes(phase)) return scoreSameBrain(round, action, input, now);
    if (index === 2 && ['play', 'expired'].includes(phase)) {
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
    const playSpare = index === 1 && step === 2 && round.points[0] === round.points[1];
    if ((step >= 2 && !playSpare) || (index === 2 && round.points.includes(2))) {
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
    if (index === 1 && phase !== 'ready' && phase !== 'complete') {
      round.prompt = config.sameBrain[step];
      round.attempts = game.gauntletPlay.attempts;
      round.matched = game.gauntletPlay.matched;
    }
    if (index === 2 && phase !== 'ready') {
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
      categoryIntro: null,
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
    if (game.stage > 1 || game.welcome || game.categoryIntro != null || game.estimate || game.elimination || game.clue || game.used.includes(key)) return false;
    const [bonusColumn, bonusRow] = bonusFor(game.content, game.stage);
    const bonus = column === bonusColumn && row === bonusRow;
    game.clue = { column, row, key, value: value(game.stage, row), bonus };
    return true;
  }

  function continueCategoryIntro(game) {
    if (game.stage > 1 || game.categoryIntro == null) return false;
    const total = game.content.rounds[game.stage].length;
    game.categoryIntro = game.categoryIntro < total ? game.categoryIntro + 1 : null;
    return true;
  }

  function closeClue(game) {
    if (!game.clue) return false;
    game.used.push(game.clue.key);
    clearPrompt(game);
    return true;
  }

  function selectTeam(game, id) {
    if (game.gauntletPlay || game.clue?.bonus || !game.active.includes(id) || game.tried.includes(id) || game.judged || game.stage === 2) return false;
    if (game.stage < 2 ? !game.clue : !game.presented) return false;
    game.selected = game.selected === id ? null : id;
    return true;
  }

  function judge(game, correct) {
    if ((game.clue?.bonus && game.clue.wager === undefined) || game.selected === null || game.judged) return false;
    const id = game.selected;
    const points = game.clue?.wager ?? game.clue?.value ?? 1;
    if (correct) {
      game.scores[id] += points;
      if (game.stage < 2) game.boardControl = id;
      game.judged = true;
    } else if (game.clue?.bonus) {
      game.scores[id] -= points;
      game.judged = true;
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

  const openingPrizes = [
    { place: 'Winner', prize: 'LEGO Set!!' },
    { place: '2nd Place', prize: 'Custom Professional Car Detailing!!' },
    { place: '3rd Place', prize: 'Ornament' },
    { place: '4th Place', prize: 'I guess you will find out...' }
  ];

  function reapingComplete(draw) {
    return Boolean(draw?.plan?.length && draw.shown === draw.plan.length);
  }

  function prizesComplete(draw) {
    return reapingComplete(draw) && draw.prizeIndex === openingPrizes.length - 1;
  }

  function revealOpeningPrize(game) {
    const draw = game.reaping;
    if (!game.welcome || game.estimate || !reapingComplete(draw)) return false;
    const next = (draw.prizeIndex ?? -2) + 1;
    if (next >= openingPrizes.length) return false;
    draw.prizeIndex = next;
    return true;
  }

  function openingLineup(game) {
    const teams = game.active.length;
    const familyTeams = Math.min(teams, 3);
    const familyQuestions = game.content.family.length;
    return [
      { title: 'Fermi Game', detail: 'The closest estimate gets first pick on the Jeopardy board.' },
      { title: stages[0], detail: 'Buzz in for clues across five categories. One bonus clue lets you wager points.' },
      { title: stages[1], detail: 'Scores carry over. ' + (teams > 3 ?
        'The top three teams advance.' : 'All teams advance.') },
      { title: titles[2], detail: familyQuestions + (familyQuestions === 1 ? ' question. ' : ' questions. ') +
        'Rarer valid answers score more.' + (familyTeams > 2 ? ' The top two teams advance.' : '') },
      { title: titles[3], detail: teams > 1 && game.content.gauntletChallenges ?
        gauntletNames.join(' · ') : 'The final challenge decides the winner.' },
      { title: 'Awards', detail: 'Final standings and prize presentations.' }
    ];
  }

  function revealLineupStep(game) {
    const draw = game.reaping;
    if (!game.welcome || game.estimate || !prizesComplete(draw)) return false;
    const next = (draw.lineupStep ?? -1) + 1;
    if (next > openingLineup(game).length) return false;
    draw.lineupStep = next;
    return true;
  }

  const reapingNameKey = name => name.trim().normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ');
  const reapingPairKey = pair => JSON.stringify(pair.map(reapingNameKey).sort());
  const blockedReapingPairs = new Set([['Tom', 'Rio'], ['Tom', 'Stephanie'], ['Rio', 'Stephanie']].map(reapingPairKey));
  const isBlockedPair = pair => blockedReapingPairs.has(reapingPairKey(pair));

  function chooseReapingPlan(female, male, random) {
    const women = new Set(female);
    const isMixed = ([first, second]) => women.has(first) !== women.has(second);
    const best = [];
    let bestMixed = -1;

    function pairPlayers(remaining, plan, mixed, solo) {
      if (!remaining.length) {
        if (mixed < bestMixed) return;
        if (mixed > bestMixed) {
          best.length = 0;
          bestMixed = mixed;
        }
        best.push({ plan, solo });
        return;
      }

      const [first, ...others] = remaining;
      if (remaining.length % 2) pairPlayers(others, plan, mixed, [first]);
      others.forEach((second, i) => {
        const pair = [first, second];
        if (isBlockedPair(pair)) return;
        const rest = others.filter((_, index) => index !== i);
        pairPlayers(rest, [...plan, pair], mixed + Number(isMixed(pair)), solo);
      });
    }

    pairPlayers([...female, ...male], [], 0, []);
    if (!best.length) return null;
    const { plan, solo } = best[Math.floor(random() * best.length)];

    function shuffled(teams) {
      for (let index = teams.length - 1; index > 0; index--) {
        const swapWith = Math.floor(random() * (index + 1));
        [teams[index], teams[swapWith]] = [teams[swapWith], teams[index]];
      }
      return teams;
    }

    return [...shuffled(plan.filter(isMixed)), ...shuffled(plan.filter(pair => !isMixed(pair))), ...(solo.length ? [solo] : [])];
  }

  function prepareReaping(game, input, random = Math.random) {
    if (!game.reaping || game.reaping.plan) return false;
    const female = input.female.map(name => name.trim()).filter(Boolean);
    const male = input.male.map(name => name.trim()).filter(Boolean);
    const players = [...female, ...male];
    if (players.length < 1 || players.length > 8) throw new Error('Enter between 1 and 8 players across the two pools.');
    if (players.some(name => name.length > 32)) throw new Error('Use player names up to 32 characters.');
    if (new Set(players.map(reapingNameKey)).size !== players.length) {
      throw new Error('Use distinct player names. Add an initial if two players share a name.');
    }
    const plan = chooseReapingPlan(female, male, random);
    if (!plan) throw new Error('Could not prepare a draw for these players. Check the player pools and try again.');
    game.roster = { female, male };
    game.reaping.plan = plan;
    return true;
  }

  function revealTeam(game, random = Math.random) {
    const draw = game.reaping;
    if (!draw?.plan || draw.shown >= draw.plan.length) return false;
    const pending = draw.plan.slice(draw.shown);
    if (pending.some(isBlockedPair)) {
      const remaining = new Set(pending.flat());
      const revised = game.roster && chooseReapingPlan(
        game.roster.female.filter(name => remaining.has(name)),
        game.roster.male.filter(name => remaining.has(name)),
        random
      );
      if (!revised) throw new Error('Start a fresh draw to continue.');
      draw.plan = [...draw.plan.slice(0, draw.shown), ...revised];
    }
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

  function stageReady(game, skipFamily = false) {
    return game.stage < 4 && !game.clue && !game.phone && !game.welcome && !game.elimination && game.categoryIntro == null &&
      (game.stage !== 3 || !game.gauntletPlay || gauntletComplete(game)) &&
      (game.stage !== 2 || skipFamily || (game.current === game.content.family.length - 1 && Boolean(game.familyEntries)));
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
    if (opening && (!prizesComplete(game.reaping) || game.reaping.lineupStep !== openingLineup(game).length)) return false;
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
      game.categoryIntro = 0;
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

  function skipFamily(game, chosen) {
    return game.stage === 2 && advance(game, chosen, true);
  }

  function advance(game, chosen, skipFamily = false) {
    if (!stageReady(game, skipFamily) || game.estimate) return false;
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
    game.categoryIntro = game.stage === 1 ? 0 : null;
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
      const { plan, shown, prizeIndex, lineupStep } = game.reaping;
      if (lineupStep != null && prizesComplete(game.reaping)) {
        const lineup = openingLineup(game);
        view.lineup = { steps: lineup.slice(0, lineupStep), complete: lineupStep === lineup.length };
        return view;
      }
      const prize = openingPrizes[prizeIndex];
      if (reapingComplete(game.reaping) && (prizeIndex === -1 || prize)) {
        view.prizeIntro = { ...prize, index: prizeIndex, complete: prizeIndex === openingPrizes.length - 1 };
        return view;
      }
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
    if (stage < 2 && game.categoryIntro != null) {
      const categories = game.content.rounds[stage];
      view.categoryIntro = {
        total: categories.length,
        revealed: categories.slice(0, game.categoryIntro).map(category => category.name)
      };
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
          if (item.useBuiltInBank === false) question.useBuiltInBank = false;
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
    if (game.stage > 1 || game.welcome || game.categoryIntro != null || game.estimate || game.phone || !game.active.includes(team) || game.callsUsed.includes(team)) return false;
    game.callsUsed.push(team);
    game.phone = { team, ends: now + 60000 };
    return true;
  }

  function endCall(game) {
    if (!game.phone) return false;
    game.phone = null;
    return true;
  }

  const api = { startReaping, prepareReaping, revealTeam, revealOpeningPrize, revealLineupStep, hasElimination, bonusFor, wager, startCall, endCall, startEstimate, revealEstimate, continueEstimate, continueCategoryIntro,
    cutoffTeams, requestAdvance, revealElimination, continueElimination, presentPrompt, endFamilyTimer, familyRemaining, titles, stages, clone, value, newGame, selectClue, closeClue, selectTeam, judge, scoreFamily, familyPointOptions, answerKey, parseAnswerSheet, nextPrompt, ranks, advance, skipFamily, audience, normalizeContent,
    gauntletNames, sameBrainAttempts, upgradeGauntletChallenges, newGauntlet, playGauntlet, gauntletComplete };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Games = api;
})();
