(() => {
  const titles = ['Jeopardy', 'Jeopardy', 'Family Krillion', 'The Gauntlet'];
  const stages = ['Jeopardy Round 1', 'Jeopardy Round 2', 'Family Krillion', 'The Gauntlet'];
  const bonusFor = (content, round) => content.bonus?.[round] ?? [[2, 2], [3, 3]][round];
  const clone = value => JSON.parse(JSON.stringify(value));
  const value = (round, row) => (round + 1) * (row + 1) * 100;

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
    if (game.clue?.bonus || !game.active.includes(id) || game.tried.includes(id) || game.judged || game.showAnswer || game.stage === 2) return false;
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
    if (game.stage < 2 || game.stage > 3 || game.presented || game.estimate || game.phone) return false;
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
      (game.stage !== 2 || (game.current === game.content.family.length - 1 && Boolean(game.familyEntries)));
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
    const photoId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/u.test(value) ? value : null;
    const pair = (item, label) => {
      const question = requiredText(item?.[0], label + ' question');
      const answer = requiredText(item?.[1], label + ' answer', 160);
      const cluePhoto = photoId(item?.[2]);
      const answerPhoto = photoId(item?.[3]);
      if (answerPhoto) return [question, answer, cluePhoto, answerPhoto];
      if (cluePhoto) return [question, answer, cluePhoto];
      return [question, answer];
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
      gauntlet: requiredList(data?.gauntlet, 5, 8, 'The Gauntlet').map((item, index) => pair(item, 'Gauntlet question ' + (index + 1)))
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
    cutoffTeams, requestAdvance, revealElimination, continueElimination, presentPrompt, endFamilyTimer, familyRemaining, titles, stages, clone, value, newGame, selectClue, closeClue, selectTeam, judge, scoreFamily, familyPointOptions, answerKey, parseAnswerSheet, nextPrompt, ranks, advance, audience, normalizeContent };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Games = api;
})();
