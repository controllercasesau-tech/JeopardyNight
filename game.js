(() => {
  const titles = ['Jeopardy', 'Jeopardy', 'Family Krillion', 'The Gauntlet'];
  const stages = ['Jeopardy Round 1', 'Jeopardy Round 2', 'Family Krillion', 'The Gauntlet'];
  const bonusFor = (content, round) => content.bonus?.[round] ?? [[2, 2], [3, 3]][round];
  const clone = value => JSON.parse(JSON.stringify(value));
  const value = (round, row) => (round + 1) * (row + 1) * 100;

  function newGame(content, names, penalty = true) {
    return {
      stage: 0,
      teams: names.map((name, id) => ({ id, name })),
      scores: [0, 0, 0, 0],
      active: [0, 1, 2, 3],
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
      familyEntries: null, presented: false, judged: false
    });
  }

  function selectClue(game, column, row) {
    const key = `${column}-${row}`;
    if (game.stage > 1 || game.clue || game.used.includes(key)) return false;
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

  function scoreFamily(game, entries) {
    if (game.stage !== 2 || !game.presented || game.familyEntries || entries.length !== game.active.length) return false;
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

  function advance(game, chosen) {
    if (game.stage > 3 || game.clue || (game.stage === 2 && (game.current !== game.content.family.length - 1 || !game.familyEntries))) return false;
    if (game.stage > 0 && !game.active.includes(chosen)) return false;
    if (game.stage > 0) {
      game.results.push({
        title: game.stage === 1 ? 'Jeopardy' : titles[game.stage],
        scores: ranks(game).map(id => ({ id, score: game.scores[id] })),
        [game.stage === 3 ? 'winner' : 'eliminated']: chosen
      });
      if (game.stage < 3) game.active = game.active.filter(id => id !== chosen);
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
    if (stage < 2) {
      view.board = { categories: game.content.rounds[stage].map(category => category.name), used: [...game.used] };
      if (clue?.bonus && clue.wager === undefined) {
        view.bonusPending = true;
      } else if (clue) {
        const [question, answer] = game.content.rounds[stage][clue.column].clues[clue.row];
        view.question = { label: game.content.rounds[stage][clue.column].name, value: clue.wager ?? clue.value, bonus: clue.bonus, text: question, answer: showAnswer ? answer : '' };
      }
    } else if (stage === 2) {
      const { prompt } = game.content.family[current];
      view.position = current + 1;
      view.total = game.content.family.length;
      if (presented) view.family = { prompt, entries: game.familyEntries ?? null };
    } else if (stage === 3) {
      view.position = current + 1;
      view.total = game.content.gauntlet.length;
      if (presented) {
        const [question, answer] = game.content.gauntlet[current];
        view.question = { text: question, answer: showAnswer ? answer : '' };
      }
    } else {
      const result = game.results.at(-1);
      view.winner = game.teams[result.winner].name;
      view.results = game.results.map(item => ({ title: item.title, teams: item.scores.map(({ id, score }) => ({ ...game.teams[id], score })) }));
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
    const pair = (item, label) => [
      requiredText(item?.[0], label + ' question'),
      requiredText(item?.[1], label + ' answer', 160)
    ];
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
    if (game.stage > 3 || game.phone || !game.active.includes(team) || game.callsUsed.includes(team)) return false;
    game.callsUsed.push(team);
    game.phone = { team, ends: now + 60000 };
    return true;
  }

  const api = { bonusFor, wager, startCall, titles, stages, clone, value, newGame, selectClue, closeClue, selectTeam, judge, scoreFamily, familyPointOptions, answerKey, parseAnswerSheet, nextPrompt, ranks, advance, audience, normalizeContent };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Games = api;
})();
