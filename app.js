(() => {
  const engine = window.Games;
  const app = document.querySelector('#app');
  const presenter = new URLSearchParams(location.search).get('view') === 'tv';
  const hostKey = 'games-night.host.v1';
  const displayKey = 'games-night.display.v1';
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(displayKey) : null;
  const colors = ['#5c4be8', '#ed725a', '#15a489', '#d59228'];
  const shortNames = ['Jeopardy I', 'Jeopardy II', 'Family Krillion', 'The Gauntlet'];
  const actionLabels = ['Start round 2', 'Finish Jeopardy', 'Finish Family Krillion', 'Finish the Gauntlet'];
  const logos = {
    tv: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 6 3 3M5 19l4-.8L20 7a2 2 0 0 0-3-3L6 15l-1 4Z"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 6 4 10l4 4m-3-4h9a5 5 0 1 1 0 10h-3"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 4h8v6a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8"/></svg>'
  };
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const number = value => new Intl.NumberFormat('en-AU').format(value);
  const tone = id => 'style="--team:' + colors[id] + '"';
  const button = (label, action, { variant = '', disabled = false, id, title = '' } = {}) =>
    '<button type="button" class="button ' + variant + '" data-action="' + action + '"' +
    (id === undefined ? '' : ' data-id="' + id + '"') + (title ? ' title="' + safe(title) + '"' : '') +
    (disabled ? ' disabled' : '') + '>' + label + '</button>';

  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function write(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  function initials(name) {
    return name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
  }

  function pointsLabel(stage) {
    return stage < 2 ? 'pts' : 'points';
  }

  function phoneCard(phone, host) {
    return '<section class="phone-card" role="status"><div class="ring"><span aria-hidden="true">☎</span></div>' +
      '<p class="eyebrow">Phone a Friend</p><h2>' + safe(phone.name) + '</h2><strong class="phone-timer" data-deadline="' +
      phone.ends + '">1:00</strong><p class="phone-status">Waiting for them to pick up…</p>' +
      (host ? '<div class="phone-buttons">' + button('Picked up', 'phone-end', { variant: 'primary' }) + button('End call', 'phone-end') + '</div>' : '') +
      '</section>';
  }

  function tickPhone() {
    const timer = app.querySelector('[data-deadline]');
    if (!timer) return;
    const remaining = Math.max(0, Math.ceil((Number(timer.dataset.deadline) - Date.now()) / 1000));
    timer.textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    if (!remaining) {
      timer.closest('.phone-card').classList.add('phone-expired');
      timer.nextElementSibling.textContent = 'Time’s up';
      const pickup = timer.parentElement.querySelector('.phone-buttons .primary');
      if (pickup) pickup.disabled = true;
    }
  }
  setInterval(tickPhone, 100);

  function makeBoard(round, stage, used, interactive) {
    return '<div class="board ' + (interactive ? 'board-host' : 'board-tv') + '">' + round.map((name, column) =>
      '<div class="board-column"><div class="category">' + safe(name) + '</div>' +
      Array.from({ length: 5 }, (_, row) => {
        const played = used.includes(column + '-' + row);
        const score = number(engine.value(stage, row));
        if (interactive) {
          return '<button type="button" class="tile' + (played ? ' used' : '') + '" data-action="clue" data-id="' + column + '-' + row +
            '" aria-label="' + safe(name + ', ' + score + ' points' + (played ? ', played' : '')) + '"' + (played ? ' disabled' : '') + '>' +
            (played ? '<span aria-hidden="true">✓</span>' : score) + '</button>';
        }
        return '<div class="tile' + (played ? ' used' : '') + '">' + (played ? '' : score) + '</div>';
      }).join('') + '</div>'
    ).join('') + '</div>';
  }

  function familyBoard(teams, entries) {
    return '<div class="family-results">' + teams.map(team => {
      const entry = entries?.find(item => item.id === team.id);
      return '<article class="family-team" ' + tone(team.id) + '><span>' + safe(team.name) + '</span><strong>' +
        (entry ? safe(entry.answer || 'Pass') : '···') + '</strong>' +
        (entry ? '<b>' + number(entry.points) + ' pts</b>' : '') + '</article>';
    }).join('') + '</div>';
  }

  function questionCard(question, stage) {
    return '<section class="question-card">' + (question.label ?
      '<p class="question-tag">' + safe(question.bonus ? 'Bonus · ' + question.label : question.label) + '<span>' + number(question.value) + ' pts' + (question.bonus ? ' wagered' : '') + '</span></p>' :
      '<p class="question-tag">' + engine.titles[stage] + '</p>') +
      '<h2>' + safe(question.text) + '</h2>' +
      (question.answer ? '<div class="revealed-answer"><span>Answer</span><strong>' + safe(question.answer) + '</strong></div>' : '') +
      '</section>';
  }

  function summary(results, winner) {
    return '<section class="winner"><div class="winner-icon">' + logos.trophy + '</div><p class="eyebrow">Games Night champions</p><h2>' + safe(winner) +
      '</h2><div class="final-results">' + [...results].reverse().map(result =>
        '<article><h3>' + safe(result.title) + '</h3>' + result.teams.map(team =>
          '<div><span>' + safe(team.name) + '</span><strong>' + number(team.score) + '</strong></div>'
        ).join('') + '</article>'
      ).join('') + '</div></section>';
  }

  if (presenter) {
    document.body.classList.add('presenter');
    document.title = 'Games Night • TV';
    const frame = document.createElement('main');
    frame.className = 'tv-layout';
    const fullscreen = document.createElement('button');
    fullscreen.className = 'button fullscreen';
    fullscreen.textContent = 'Full screen';
    fullscreen.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        fullscreen.textContent = 'Use browser full screen';
      }
    });
    document.addEventListener('fullscreenchange', () => {
      fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    });
    app.append(frame, fullscreen);

    function render(view) {
      if (!view) {
        frame.innerHTML = '<section class="tv-wait"><div class="brand-mark">G</div><h1>Games Night</h1><p>Waiting for the host to open the game.</p></section>';
        return;
      }
      const stage = view.stage;
      const subtitle = stage < 2 ? 'Round ' + (stage + 1) : view.total ? 'Question ' + view.position + ' of ' + view.total : '';
      let body;
      if (stage === 4) {
        body = summary(view.results, view.winner);
      } else if (view.phone) {
        body = phoneCard(view.phone, false);
      } else if (view.bonusPending) {
        body = '<section class="tv-wait"><h2>Bonus clue</h2><p>Place your wager.</p></section>';
      } else if (view.question) {
        body = questionCard(view.question, stage);
      } else if (view.board) {
        body = makeBoard(view.board.categories, stage, view.board.used, false);
      } else if (view.family) {
        const family = view.family;
        body = '<section class="tv-survey"><h2>' + safe(family.prompt) + '</h2>' + familyBoard(view.teams, family.entries) +
          (family.entries ? '' : '<p class="family-instruction">Each team writes down one answer.</p>') + '</section>';
      } else {
        body = '<section class="tv-wait"><h2>Get ready</h2><p>Question ' + view.position + ' of ' + view.total + '</p></section>';
      }

      frame.innerHTML = '<header class="tv-heading"><div class="brand-mark">G</div><h1>' + (engine.titles[stage] ?? 'Games Night') +
        '</h1>' + (subtitle ? '<span>' + subtitle + '</span>' : '') + '</header><div class="tv-body">' + body + '</div>' +
        (stage < 4 ? '<footer class="tv-scores">' + view.teams.map(team =>
          '<div class="tv-team' + (view.selected === team.id ? ' is-selected' : '') + '" ' + tone(team.id) + '><span>' + safe(team.name) +
          '</span><strong>' + number(team.score) + '</strong>' + (view.selected === team.id ? '<small>Buzzed in</small>' : '') + '</div>'
        ).join('') + '</footer>' : '');
      tickPhone();
    }

    render(read(displayKey, null));
    channel?.addEventListener('message', event => {
      if (event.data?.type === 'display') render(event.data.view);
    });
    window.addEventListener('storage', event => {
      if (event.key === displayKey) render(read(displayKey, null));
    });
    channel?.postMessage({ type: 'display-ready' });
    return;
  }

  const saved = read(hostKey, null);
  let state = saved?.game ?? engine.newGame(engine.clone(window.sampleGames), ['Team 1', 'Team 2', 'Team 3', 'Team 4']);
  function upgradeFamily(game) {
    const questions = game.content.family;
    if (game.stage < 2 && questions.every((item, index) => item.prompt === window.previousSampleFamily[index])) {
      game.content.family = engine.clone(window.sampleGames.family);
    }
    return game;
  }
  upgradeFamily(state);
  const uploadedSheets = new Map();
  const builtInSheets = new Map();
  const sheetKey = question => JSON.stringify([
    question.archive?.date, question.archive?.dive, question.archive?.number, question.prompt.trim()
  ]);

  function builtInSheet(key) {
    const text = window.familyKrillionBanks?.[key];
    if (!text) return undefined;
    if (!builtInSheets.has(key)) builtInSheets.set(key, engine.parseAnswerSheet(text));
    return builtInSheets.get(key);
  }

  let history = saved?.history ?? [];
  let storageAvailable = true;
  let message = '';
  let draft = null;
  let draftNames = [];
  let draftPenalty = true;
  let editTab = 'teams';
  let editorIndex = 0;
  let tvWindow;
  const modal = document.createElement('dialog');
  document.body.append(modal);

  function broadcast() {
    const view = engine.audience(state);
    write(displayKey, view);
    channel?.postMessage({ type: 'display', view });
  }

  channel?.addEventListener('message', event => {
    if (event.data?.type === 'display-ready') broadcast();
  });

  function persist() {
    storageAvailable = write(hostKey, { game: state, history });
    broadcast();
  }

  function change(update) {
    const previous = engine.clone(state);
    if (update(state) === false) return;
    history.push(previous);
    if (history.length > 20) history.shift();
    message = '';
    persist();
    render();
  }

  function undo() {
    if (!history.length) return;
    const callsUsed = state.callsUsed;
    state = upgradeFamily(history.pop());
    state.callsUsed = callsUsed;
    state.phone = null;
    message = 'Last action undone.';
    persist();
    render();
  }

  function showModal(title, contents, className = '') {
    modal.className = className;
    modal.innerHTML = '<div class="modal-header"><h2 id="dialog-title">' + title + '</h2>' +
      '<button type="button" class="icon-close" aria-label="Close" data-action="dismiss">×</button></div>' + contents;
    modal.setAttribute('aria-labelledby', 'dialog-title');
    if (!modal.open) modal.showModal();
  }

  function rankings() {
    return '<aside class="card scores-card"><div class="card-heading"><div><h2>Scoreboard</h2><p>' +
      state.active.length + ' teams ' + (state.stage === 4 ? 'in the finale' : 'in play') + '</p></div>' +
      button('Adjust', 'score-modal', { variant: 'quiet', disabled: state.stage === 4 }) + '</div>' +
      '<div class="team-list">' + engine.ranks(state).map(id =>
        '<div class="score-team" ' + tone(id) + '><span class="team-avatar">' + safe(initials(state.teams[id].name)) +
        '</span><span class="team-name">' + safe(state.teams[id].name) + '</span><span class="team-points">' + number(state.scores[id]) + '</span></div>'
      ).join('') + '</div>' +
      (state.results.some(item => item.eliminated !== undefined) ?
        '<div class="eliminated"><strong>Eliminated</strong>' + state.results.filter(item => item.eliminated !== undefined)
          .map(item => '<span>' + safe(state.teams[item.eliminated].name) + '</span>').join('') + '</div>' : '') +
      '</aside>';
  }

  function currentPanel(view) {
    const stage = state.stage;
    if (stage === 4) return summary(view.results, view.winner);
    if (stage < 2) {
      if (view.bonusPending) return '<div class="prompt-preview"><p class="eyebrow">Bonus clue</p><h3>Set a team’s wager before revealing the clue.</h3></div>';
      if (state.clue) return questionCard(view.question, stage);
      const remaining = 25 - state.used.length;
      return '<div class="card-heading"><div><h2>Clue board</h2><p>Select a point value to put the clue on TV.</p></div><span class="count">' +
        remaining + ' / 25 left</span></div>' + makeBoard(view.board.categories, stage, view.board.used, true);
    }
    const total = stage === 2 ? state.content.family.length : state.content.gauntlet.length;
    const heading = '<div class="card-heading"><div><h2>Question ' + (state.current + 1) +
      '</h2><p>' + (stage === 2 ? 'Give each team time to write one answer.' : 'Select the team that buzzes in first.') +
      '</p></div><span class="count">' + (state.current + 1) + ' / ' + total + '</span></div>';
    if (stage === 3 && view.question) return heading + questionCard(view.question, stage);

    const prompt = stage === 2 ? state.content.family[state.current].prompt : state.content.gauntlet[state.current][0];
    return heading + '<div class="prompt-preview"><span class="eyebrow">' + (state.presented ? 'Live on TV' : 'Up next') +
      '</span><h3>' + safe(prompt) + '</h3>' +
      (!state.presented ? button('Show on TV', 'present', { variant: 'primary' }) : '') + '</div>' +
      (stage === 2 && state.presented ? familyBoard(view.teams, view.family.entries) : '');
  }

  function teamButtons() {
    return '<div class="team-buttons">' + state.active.map(id => button(safe(state.teams[id].name), 'team', {
      id,
      variant: 'team-choice' + (state.selected === id ? ' chosen' : ''),
      disabled: state.tried.includes(id) || state.judged || state.showAnswer
    })).join('') + '</div>';
  }

  function judgeBox(answer) {
    return '<section class="card control-card"><div class="card-heading"><div><h2>Host controls</h2><p>Select the team that buzzed in.</p></div></div>' +
      '<div class="answer-preview"><span class="eyebrow">Host answer</span><strong>' + safe(answer) + '</strong></div>' +
      (state.clue?.bonus ? '<p>' + safe(state.teams[state.selected].name) + ' wagered ' + number(state.clue.wager) + ' points.</p>' : teamButtons()) + '<div class="judging">' +
      button('Correct', 'correct', { variant: 'correct', disabled: state.selected === null || state.judged || state.showAnswer }) +
      button('Incorrect', 'incorrect', { variant: 'incorrect', disabled: state.selected === null || state.judged || state.showAnswer }) +
      '</div>' + button('Reveal answer on TV', 'reveal-answer', { variant: 'quiet wide', disabled: state.showAnswer }) +
      (state.stage < 2 ? button('Return to board', 'close-clue', { variant: 'primary wide' }) : nextButton()) +
      '</section>';
  }

  function nextButton() {
    const total = state.stage === 2 ? state.content.family.length : state.content.gauntlet.length;
    return state.current + 1 < total ? button('Next question', 'next', { variant: 'primary wide' }) :
      button(actionLabels[state.stage], 'advance-modal', { variant: 'primary wide' });
  }

  function familySource(question) {
    const archive = question.archive;
    const link = archive ? '<a href="https://github.com/Microhx/krillion-answers/tree/main/data/daily/' + safe(archive.date) +
      '" target="_blank" rel="noopener noreferrer">Open Dive #' + archive.dive + ', question ' + archive.number + '</a>' : '';
    const key = sheetKey(question);
    const uploaded = uploadedSheets.get(key);
    const builtIn = uploaded ? undefined : builtInSheet(key);
    const status = uploaded ? number(uploaded.size) + ' lookup terms from your answer sheet.' :
      builtIn ? 'Built-in answer bank active · ' + number(builtIn.size) + ' lookup terms.' :
        'Enter points yourself or load a scored answer sheet.';
    return '<div class="family-sources">' + link +
      '<p class="family-feedback" role="status">' + status + '</p>' +
      button(uploaded || builtIn ? 'Use a different answer sheet' : 'Load answer sheet', 'load-family-sheet', { variant: 'quiet' }) +
      '<input hidden type="file" accept=".txt,text/plain" data-family-sheet></div>';
  }

  function familyControls() {
    const question = state.content.family[state.current];
    if (state.familyEntries) {
      return '<section class="card control-card"><div class="card-heading"><div><h2>Scores revealed</h2><p>All three answers are on TV.</p></div></div>' + nextButton() + '</section>';
    }
    const options = engine.familyPointOptions(question);
    return '<section class="card control-card"><div class="card-heading"><div><h2>Score all three teams</h2><p>Collect all three answers before revealing scores.</p></div></div>' +
      familySource(question) +
      '<form id="family-form" class="family-form">' + state.active.map(id =>
        '<div class="family-score-row"><label class="field"><span>' + safe(state.teams[id].name) + '</span><input name="answer-' + id +
        '" placeholder="Team answer" maxlength="160" autocomplete="off"></label><label class="field"><span>Points</span><select name="points-' + id +
        '" required><option value="">Set</option>' + options.map(points =>
          '<option value="' + points + '">' + points + (points === 0 ? ' · Pass / invalid' : points === 60 ? ' · Valid unlisted' : '') + '</option>'
        ).join('') + '</select></label></div>'
      ).join('') + '<button type="submit" class="button primary wide">Reveal all three scores</button></form></section>';
  }

  function fillFamilyScore(input) {
    const question = state.content.family[state.current];
    const key = engine.answerKey(input.value);
    const points = input.form.elements['points-' + input.name.slice('answer-'.length)];
    const source = sheetKey(question);
    const uploaded = uploadedSheets.get(source);
    const match = uploaded?.get(key) ??
      question.answers?.find(([answer]) => engine.answerKey(answer) === key)?.[1] ??
      (uploaded ? undefined : builtInSheet(source)?.get(key));
    points.value = match ?? '';
  }

  app.addEventListener('input', event => {
    if (event.target.form?.id === 'family-form' && event.target.name.startsWith('answer-')) fillFamilyScore(event.target);
  });

  async function loadFamilySheet(input, question) {
    if (!input.files[0]) return;
    const feedback = input.parentElement.querySelector('.family-feedback');
    try {
      const answers = engine.parseAnswerSheet(await input.files[0].text());
      if (!answers.size) throw new Error('Use the prompt’s plain-text answer sheet, with one scored answer per line.');
      uploadedSheets.set(sheetKey(question), answers);
      feedback.textContent = number(answers.size) + ' lookup terms from your answer sheet.';
      app.querySelectorAll('#family-form input').forEach(field => {
        if (field.value.trim()) fillFamilyScore(field);
      });
    } catch (failure) {
      feedback.textContent = failure.message;
    }
    input.value = '';
  }

  app.addEventListener('change', event => {
    if (event.target.hasAttribute('data-family-sheet')) loadFamilySheet(event.target, state.content.family[state.current]);
  });

  app.addEventListener('submit', event => {
    if (event.target.id !== 'family-form') return;
    event.preventDefault();
    const values = new FormData(event.target);
    const entries = state.active.map(id => ({
      answer: String(values.get('answer-' + id) ?? ''),
      points: values.get('points-' + id) === '' ? NaN : Number(values.get('points-' + id))
    }));
    change(game => {
      if (engine.scoreFamily(game, entries)) return true;
      app.querySelector('.family-feedback').textContent = 'Pick points for each team. Use 60 for a valid unlisted answer and zero for a pass or invalid answer. Matching answers need the same score.';
      return false;
    });
  });

  function hostControls() {
    if (state.clue?.bonus && state.clue.wager === undefined) {
      return '<section class="card control-card"><div class="card-heading"><div><h2>Bonus wager</h2><p>Choose the team playing the bonus.</p></div></div>' +
        button('Set wager', 'wager-modal', { variant: 'primary wide' }) +
        button('Skip clue', 'close-clue', { variant: 'quiet wide' }) + '</section>';
    }
    if (state.stage < 2 && state.clue) {
      return judgeBox(state.content.rounds[state.stage][state.clue.column].clues[state.clue.row][1]);
    }
    if (state.stage === 2 && state.presented) return familyControls();
    if (state.stage === 3 && state.presented) return judgeBox(state.content.gauntlet[state.current][1]);
    return '';
  }

  function render() {
    const stage = state.stage;
    const view = engine.audience(state);
    app.innerHTML = '<header class="topbar"><div class="top-inner"><div class="brand"><span class="brand-mark">G</span><div><strong>Games Night</strong>' +
      '<small>Host console</small></div></div><div class="top-actions">' +
      button(logos.edit + ' Setup & questions', 'setup', { variant: 'top-quiet' }) +
      button(logos.tv + ' Open TV display', 'open-tv', { variant: 'top-primary' }) +
      '</div></div></header><main class="host-layout"><nav class="progress" aria-label="Games night stages">' +
      shortNames.map((name, index) => '<span class="step ' + (stage === index ? 'current' : stage > index ? 'complete' : '') + '"' +
        (stage === index ? ' aria-current="step"' : '') + '><b>' + (stage > index ? '✓' : '0' + (index + 1)) +
        '</b><span>' + name + '</span></span>').join('') + '</nav>' +
      '<header class="hero stage-' + stage + '"><div class="hero-info"><span class="eyebrow">' +
      (stage === 4 ? 'Final standings' : stage === 0 ? 'Round 1 of 2' : stage === 1 ? 'Round 2 of 2' : stage === 2 ? 'Three teams' : 'Head to head') +
      '</span><h1>' + (engine.titles[stage] ?? 'Games Night') + '</h1><p>' +
      ['Four teams on the board. Scores carry into round two.', 'The lowest-scoring team is eliminated after this round.',
        'All three teams answer. Rarer valid answers earn more points.', 'Two teams face off for the win.', 'See who took the night.'][stage] +
      '</p></div><div class="hero-art" aria-hidden="true"><span></span><i></i><b></b></div></header>' +
      '<div class="host-grid"><section class="card play-card">' + currentPanel(view) + '</section>' +
      '<div class="host-side">' + hostControls() + rankings() + '</div></div>' +
      '<footer class="host-footer"><div class="footer-status" role="status">' +
      safe(message || (storageAvailable ? 'Game saved in this browser' : 'Browser storage unavailable. Keep this window open.')) +
      '</div><div class="footer-actions">' +
      (stage < 4 ? button('Phone a Friend', 'phone-modal', { variant: 'quiet' }) : '') +
      button(logos.undo + ' Undo', 'undo', { variant: 'quiet', disabled: !history.length }) +
      (stage === 4 ? button('New game', 'reset-modal', { variant: 'primary' }) :
        button(actionLabels[stage], 'advance-modal', { variant: 'footer-next', disabled: Boolean(state.clue) || (stage === 2 && (state.current !== state.content.family.length - 1 || !state.familyEntries)) })) +
      '</div></footer></main>' + (state.phone ? '<div class="phone-overlay">' + phoneCard(engine.audience(state).phone, true) + '</div>' : '');
    if (state.phone) app.querySelectorAll('.topbar, .host-layout').forEach(item => { item.inert = true; });
    tickPhone();
  }

  function setup() {
    draft = engine.clone(state.content);
    draftNames = state.teams.map(team => team.name);
    draftPenalty = state.penalty;
    editTab = 'teams';
    editorIndex = 0;
    drawSetup();
  }

  const field = (label, name, value, limit, multiline = false) =>
    '<label class="field"><span>' + safe(label) + '</span>' + (multiline ?
      '<textarea rows="2" data-field="' + name + '" maxlength="' + limit + '">' + safe(value) + '</textarea>' :
      '<input data-field="' + name + '" type="text" value="' + safe(value) + '" maxlength="' + limit + '">') + '</label>';
  const pairFields = ([question, answer], row, label) =>
    '<div class="editor-pair">' + field(label, 'question-' + row, question, 280, true) +
      field('Answer', 'answer-' + row, answer, 160) + '</div>';

  function drawSetup() {
    const tabs = [['teams', 'Teams & rules'], ['0', 'Jeopardy I'], ['1', 'Jeopardy II'], ['family', 'Family Krillion'], ['gauntlet', 'Gauntlet']];
    let picker = '';
    let form;
    if (editTab === 'teams') {
      form = '<div class="editor-teams">' + draftNames.map((name, index) => field('Team ' + (index + 1), 'name-' + index, name, 32)).join('') + '</div>' +
        '<label class="check"><input type="checkbox" data-field="penalty"' + (draftPenalty ? ' checked' : '') +
        '> Deduct the clue value for incorrect Jeopardy answers</label>';
    } else {
      const list = editTab === 'family' ? draft.family : editTab === 'gauntlet' ? draft.gauntlet : draft.rounds[Number(editTab)];
      picker = '<label class="field pick"><span>' + (/^[01]$/.test(editTab) ? 'Category' : 'Question') + '</span><select data-field="editor-index">' +
        list.map((item, index) => '<option value="' + index + '"' + (index === editorIndex ? ' selected' : '') + '>' +
          safe(item.name ?? 'Question ' + (index + 1)) + '</option>').join('') + '</select></label>';
      const item = list[editorIndex];
      if (editTab === 'gauntlet') {
        form = pairFields(item, 0, 'Question') + '<div class="editor-add">' +
          button('Add question', 'add-gauntlet', { disabled: list.length >= 8 }) +
          button('Remove question', 'remove-gauntlet', { disabled: list.length <= 5 }) + '</div>';
      } else if (editTab === 'family') {
        form = field('Question', 'prompt', item.prompt, 280, true) +
          familySource(item) +
          button('Load my ten selected topics', 'family-preset', { variant: 'quiet' }) +
          '<div class="survey-editor">' +
          item.answers.map(([answer, points], index) => '<div class="survey-edit-row">' + field('Answer ' + (index + 1), 'answer-' + index, answer, 160) +
            '<label class="field"><span>Points</span><input type="number" min="1" max="999" data-field="points-' + index + '" value="' + safe(points) +
            '"></label>' + button('Remove', 'remove-answer', { id: index, disabled: item.answers.length === 0 }) + '</div>'
          ).join('') + '</div>' + button('Add answer', 'add-answer', { disabled: item.answers.length >= 999 });
      } else {
        const [bonusColumn, bonusRow] = engine.bonusFor(draft, Number(editTab));
        form = field('Category name', 'category', item.name, 34) + item.clues.map((pair, row) =>
          pairFields(pair, row, number(engine.value(Number(editTab), row)) + ' points' + (bonusColumn === editorIndex && bonusRow === row ? ' · Bonus' : '')) +
          button('Make this the bonus clue', 'mark-bonus', { id: row, variant: 'quiet', disabled: bonusColumn === editorIndex && bonusRow === row })).join('');
      }
    }

    showModal('Setup & questions',
      '<div class="editor-tabs" aria-label="Setup sections">' + tabs.map(([tab, label]) => button(label, 'edit-tab', {
        id: tab, variant: editTab === tab ? 'primary' : 'quiet'
      })).join('') + '</div><div class="editor-body">' + picker + form + '</div><p class="modal-error" role="alert"></p>' +
      '<div class="modal-footer editor-footer"><div>' + button('Import JSON', 'import') + button('Download template', 'template') + button('Export JSON', 'export') + button('Restart game', 'reset-modal', { variant: 'quiet' }) +
      '<input type="file" accept=".json,application/json" hidden data-field="import-file"></div><div>' +
      button('Cancel', 'dismiss', { variant: 'quiet' }) + button('Save setup', 'save-setup', { variant: 'primary' }) + '</div></div>',
      'editor-dialog');
  }

  function editField(target) {
    const key = target.dataset.field;
    const row = Number(key.split('-').at(-1));
    if (key === 'penalty') draftPenalty = target.checked;
    else if (key.startsWith('name-')) draftNames[row] = target.value;
    else if (key === 'editor-index' || key === 'import-file') return;
    else if (editTab === 'family') {
      const item = draft.family[editorIndex];
      if (key === 'prompt') item.prompt = target.value;
      else item.answers[row][key.startsWith('answer-') ? 0 : 1] = key.startsWith('answer-') ? target.value : Number(target.value);
    } else if (editTab === 'gauntlet') {
      draft.gauntlet[editorIndex][key.startsWith('question-') ? 0 : 1] = target.value;
    } else {
      const category = draft.rounds[Number(editTab)][editorIndex];
      if (key === 'category') category.name = target.value;
      else category.clues[row][key.startsWith('question-') ? 0 : 1] = target.value;
    }
  }

  function error(text) {
    const element = modal.querySelector('.modal-error');
    if (element) element.textContent = text;
  }

  function advanceModal() {
    const stage = state.stage;
    const ranks = engine.ranks(state);
    const eligible = stage === 3 ? ranks : [...ranks].reverse();
    const tie = state.scores[eligible[0]] === state.scores[eligible[1]];
    const remaining = stage < 2 ? 25 - state.used.length : (stage === 2 ? state.content.family.length : state.content.gauntlet.length) -
      state.current - Number(state.presented);
    const warning = remaining > 0 ? '<p>' + remaining + ' ' + (stage < 2 ? 'clues' : 'questions') + ' still to play.</p>' : '';
    const description = [
      'Scores carry into round two and all four teams keep playing.',
      'Choose the team to eliminate. The other three start Family Krillion on zero.',
      'Choose the team to eliminate. The other two start the Gauntlet on zero.',
      'Choose the Games Night champion.'
    ][stage];
    showModal(actionLabels[stage], '<form id="advance-form" class="modal-body"><p>' + description + '</p>' + warning +
      (stage > 0 ? (tie ? '<p class="tie-note">The cutoff is tied. Settle the tie, then select a team.</p>' : '') +
        '<div class="radio-list">' + eligible.map((id, index) =>
          '<label ' + tone(id) + '><input type="radio" required name="team" value="' + id + '"' + (!tie && index === 0 ? ' checked' : '') +
          '><span>' + safe(state.teams[id].name) + '</span><strong>' + number(state.scores[id]) + ' ' + pointsLabel(stage) + '</strong></label>'
        ).join('') + '</div>' : '') +
      '<div class="modal-footer">' + button('Keep playing', 'dismiss', { variant: 'quiet' }) +
      '<button class="button primary" type="submit">Confirm</button></div></form>');
  }

  function resetModal() {
        showModal('Start a new game?', '<div class="modal-body"><p>Scores and progress will reset. Your teams, rules and questions will carry over.</p>' +
          '<div class="modal-footer">' + button('Cancel', 'dismiss', { variant: 'quiet' }) +
          button('Start a new game', 'reset', { variant: 'primary' }) + '</div></div>');
  }

  function phoneModal() {
    showModal('Phone a Friend', '<div class="modal-body"><p>Each team gets one call across the night. Starting a call uses it and begins a 60-second countdown on the TV.</p><div class="radio-list">' +
      state.active.map(id => button(safe(state.teams[id].name) + ((state.callsUsed ?? []).includes(id) ? ' · Used' : ''), 'phone-start', {id, disabled:(state.callsUsed ?? []).includes(id)})).join('') +
      '</div></div>');
  }

  function wagerModal() {
    const teams = state.active;
    showModal('Set bonus wager', '<form id="wager-form" class="modal-body"><label class="field"><span>Team</span><select name="team">' +
      teams.map(id => '<option value="' + id + '">' + safe(state.teams[id].name) + ' · up to ' + number(Math.max(0, state.scores[id])) + ' points</option>').join('') +
      '</select></label><label class="field"><span>Points to wager</span><input type="number" name="wager" required min="0" step="1" max="' +
      Math.max(0, state.scores[teams[0]]) + '" value="0"></label><div class="modal-footer"><button class="button primary" type="submit">Lock wager and show clue</button></div></form>');
  }

  function scoreModal() {
    showModal('Adjust scores', '<form id="score-form" class="modal-body"><p>Set the score for each team in this game.</p><div class="score-editor">' +
      state.active.map(id => '<label class="field"><span>' + safe(state.teams[id].name) + '</span><input name="team-' + id +
        '" type="number" step="1" min="-999999" max="999999" value="' + state.scores[id] + '" required></label>').join('') +
      '</div><div class="modal-footer">' + button('Cancel', 'dismiss', { variant: 'quiet' }) +
      '<button class="button primary" type="submit">Save scores</button></div></form>');
  }

  app.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const id = Number(target.dataset.id);
    switch (target.dataset.action) {
      case 'phone-modal': phoneModal(); break;
      case 'phone-end': change(game => { game.phone = null; }); break;
      case 'wager-modal': wagerModal(); break;
      case 'open-tv': {
        broadcast();
        const url = new URL(location.href);
        url.searchParams.set('view', 'tv');
        if (tvWindow && !tvWindow.closed) {
          tvWindow.focus();
          return;
        }
        tvWindow = window.open(url, 'gamesNightTV', 'popup,width=1280,height=800');
        message = tvWindow ? 'Move the TV window to your extended display.' : 'Allow pop-ups for this site, then open the TV display again.';
        render();
        break;
      }
      case 'setup':
        if (state.clue || state.presented) {
          showModal('Setup & questions', '<div class="modal-body"><p>Finish the current clue or question before changing the setup.</p>' +
            '<div class="modal-footer">' + button('Restart game', 'reset-modal', { variant: 'quiet' }) + button('Back to game', 'dismiss', { variant: 'primary' }) + '</div></div>');
        } else setup();
        break;
      case 'clue': {
        const [column, row] = target.dataset.id.split('-').map(Number);
        change(game => engine.selectClue(game, column, row));
        break;
      }
      case 'close-clue': change(engine.closeClue); break;
      case 'team': change(game => engine.selectTeam(game, id)); break;
      case 'correct': change(game => engine.judge(game, true)); break;
      case 'incorrect': change(game => engine.judge(game, false)); break;
      case 'reveal-answer': change(game => { game.showAnswer = true; }); break;
      case 'present': change(game => { game.presented = true; }); break;
      case 'next': change(engine.nextPrompt); break;
      case 'load-family-sheet': app.querySelector('[data-family-sheet]').click(); break;
      case 'undo': undo(); break;
      case 'advance-modal': advanceModal(); break;
      case 'score-modal': scoreModal(); break;
      case 'reset-modal':
        resetModal();
        break;
    }
  });

  modal.addEventListener('input', event => {
    if (draft && event.target.dataset.field) editField(event.target);
  });

  modal.addEventListener('change', async event => {
    if (event.target.hasAttribute('data-family-sheet')) {
      await loadFamilySheet(event.target, draft.family[editorIndex]);
      return;
    }
    if (event.target.name === 'team' && event.target.form?.id === 'wager-form') {
      const input = event.target.form.elements.wager;
      input.max = Math.max(0, state.scores[Number(event.target.value)]);
      if (Number(input.value) > Number(input.max)) input.value = input.max;
    }
    if (event.target.dataset.field === 'editor-index') {
      editorIndex = Number(event.target.value);
      drawSetup();
    }
    if (event.target.dataset.field !== 'import-file' || !event.target.files[0]) return;
    try {
      const data = JSON.parse(await event.target.files[0].text());
      draft = engine.normalizeContent(data);
      editorIndex = 0;
      drawSetup();
    } catch (failure) {
      error(failure.message);
      event.target.value = '';
    }
  });

  modal.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(event.target);
    modal.close();
    if (event.target.id === 'advance-form') {
      const team = values.get('team');
      change(game => engine.advance(game, team === null ? null : Number(team)));
    }
    if (event.target.id === 'wager-form') {
      change(game => engine.wager(game, Number(values.get('team')), Number(values.get('wager'))));
    }
    if (event.target.id === 'score-form') {
      change(game => {
        for (const id of game.active) game.scores[id] = Number(values.get('team-' + id));
      });
    }
  });

  modal.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    switch (target.dataset.action) {
      case 'dismiss': modal.close(); break;
      case 'phone-start':
        modal.close();
        change(game => engine.startCall(game, Number(target.dataset.id)));
        break;
      case 'mark-bonus':
        draft.bonus ??= [engine.bonusFor(draft, 0), engine.bonusFor(draft, 1)];
        draft.bonus[Number(editTab)] = [editorIndex, Number(target.dataset.id)];
        drawSetup();
        break;
      case 'edit-tab':
        editTab = target.dataset.id;
        editorIndex = 0;
        drawSetup();
        break;
      case 'add-gauntlet':
        draft.gauntlet.push(['', '']);
        editorIndex = draft.gauntlet.length - 1;
        drawSetup();
        break;
      case 'remove-gauntlet':
        draft.gauntlet.splice(editorIndex, 1);
        editorIndex = Math.min(editorIndex, draft.gauntlet.length - 1);
        drawSetup();
        break;
      case 'load-family-sheet': modal.querySelector('[data-family-sheet]').click(); break;
      case 'family-preset':
        draft.family = engine.clone(window.sampleGames.family);
        editorIndex = 0;
        drawSetup();
        break;
      case 'add-answer':
        draft.family[editorIndex].answers.push(['', 10]);
        drawSetup();
        break;
      case 'remove-answer':
        draft.family[editorIndex].answers.splice(Number(target.dataset.id), 1);
        drawSetup();
        break;
      case 'import': modal.querySelector('[data-field="import-file"]').click(); break;
      case 'template':
      case 'export': {
        const data = target.dataset.action === 'template' ? engine.normalizeContent(window.sampleGames) : engine.normalizeContent(draft);
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'games-night-questions.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        break;
      }
      case 'save-setup':
        try {
          const content = engine.normalizeContent(draft);
          const names = draftNames.map(value => value.trim());
          if (names.some(name => !name) || new Set(names.map(name => name.toLocaleLowerCase())).size !== 4) {
            throw new Error('Enter four distinct team names.');
          }
          modal.close();
          change(game => {
            game.content = content;
            game.penalty = draftPenalty;
            game.teams.forEach((team, id) => { team.name = names[id]; });
            if (game.stage === 3) game.current = Math.min(game.current, content.gauntlet.length - 1);
          });
        } catch (failure) {
          error(failure.message);
        }
        break;
      case 'reset-modal': resetModal(); break;
      case 'reset':
        modal.close();
        change(game => Object.assign(game, engine.newGame(game.content, game.teams.map(team => team.name), game.penalty)));
        break;
    }
  });

  persist();
  render();
})();
