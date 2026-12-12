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
  const awards = [
    { title: 'Winners!', caption: 'Prize Time!', cue: 'winner' },
    { title: '2nd Place!', caption: 'Prize Time!', cue: 'runnerUp' },
    { title: '3rd Place!', caption: 'Consolation prize time!', cue: 'consolation' },
    { title: '4th Place!', caption: 'Loser consequence ceremony to commence...', cue: 'lastPlace' }
  ];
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
      (host ? '<div class="phone-buttons">' + button('Picked up', 'phone-pickup', { variant: 'primary' }) + button('End call', 'phone-end') + '</div>' : '') +
      '</section>';
  }

  const secondsLeft = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));

  function tickPhone(now) {
    const timer = app.querySelector('[data-deadline]');
    if (!timer) return;
    const remaining = secondsLeft(Number(timer.dataset.deadline), now);
    timer.textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    if (!remaining) {
      timer.closest('.phone-card').classList.add('phone-expired');
      timer.nextElementSibling.textContent = 'Time’s up';
      const pickup = timer.parentElement.querySelector('.phone-buttons .primary');
      if (pickup) pickup.disabled = true;
    }
  }
  function familyClock(deadline, host = false) {
    if (deadline == null) return '';
    return '<div class="family-clock" data-family-deadline="' + deadline + '"><strong></strong><span></span>' +
      (host ? button('Pens down now', 'family-stop', { variant: 'quiet' }) : '') + '</div>';
  }

  let onFamilyTimeUp;
  let onGauntletTimeUp;
  let onCountdown;
  let liveFamilyDeadline;
  function tickGauntletClock(root, now) {
    for (const clock of root.querySelectorAll('[data-gauntlet-clock]')) {
      const seconds = secondsLeft(Number(clock.dataset.gauntletClock), now);
      clock.textContent = seconds ? seconds + 's' : 'Time';
      clock.closest('.gauntlet-screen').classList.toggle('gauntlet-timed-out', !seconds);
    }
  }

  function tickClocks() {
    const now = Date.now();
    tickPhone(now);
    for (const clock of app.querySelectorAll('[data-family-deadline]')) {
      const deadline = Number(clock.dataset.familyDeadline);
      const seconds = secondsLeft(deadline, now);
      if (seconds > 0) liveFamilyDeadline = deadline;
      else if (liveFamilyDeadline === deadline) {
        liveFamilyDeadline = null;
        onFamilyTimeUp?.();
      }
      const readout = clock.querySelector('strong');
      const label = clock.querySelector('span');
      readout.textContent = seconds ? '0:' + String(seconds).padStart(2, '0') : 'Pens down';
      label.textContent = seconds ? 'Write one answer per team' : 'Answers are locked';
      clock.classList.toggle('expired', !seconds);
      const early = clock.querySelector('button');
      if (early) early.hidden = !seconds;
      const scoring = app.querySelector('[data-family-scoring]');
      if (scoring) scoring.disabled = seconds > 0;
    }
    tickGauntletClock(app, now);
    onCountdown?.(now);
    onGauntletTimeUp?.(now);
  }
  setInterval(tickClocks, 100);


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

  const photoKey = id => 'games-night.photo.' + id;
  const maxPhotoBytes = 12 * 1024 * 1024;
  const maxPhotoDataLength = Math.ceil(maxPhotoBytes / 3) * 4 + 32;
  const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const validPhoto = data => typeof data === 'string' && data.length <= maxPhotoDataLength &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/u.test(data);
  let photoDb;

  function openPhotoDb() {
    photoDb ??= new Promise((resolve, reject) => {
      const request = window.indexedDB.open('games-night-photos', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('photos');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(failure => {
      photoDb = null;
      throw failure;
    });
    return photoDb;
  }

  async function loadPhoto(id) {
    try {
      const db = await openPhotoDb();
      const source = await new Promise((resolve, reject) => {
        const request = db.transaction('photos').objectStore('photos').get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (validPhoto(source)) return source;
    } catch {
      // Older photos can still be available in local storage.
    }
    return read(photoKey(id), null);
  }

  async function savePhotos(photos) {
    const db = await openPhotoDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite');
      const store = transaction.objectStore('photos');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      for (const [id, source] of photos) store.put(source, id);
    });
  }

  function photoMarkup(id, source) {
    if (!id) return '';
    const attributes = validPhoto(source) ? 'src="' + safe(source) + '"' : 'hidden data-photo-id="' + safe(id) + '"';
    return '<img class="clue-photo" ' + attributes + ' alt="Trivia photo">';
  }

  function hydratePhotos(root) {
    for (const image of root.querySelectorAll('.editor-photo .clue-photo')) {
      const size = image.nextElementSibling;
      const showSize = () => {
        if (!image.naturalWidth) return;
        size.textContent = image.naturalWidth + ' × ' + image.naturalHeight + ' px';
        size.hidden = false;
      };
      image.addEventListener('load', showSize, { once: true });
      showSize();
    }
    for (const image of root.querySelectorAll('img[data-photo-id]')) {
      loadPhoto(image.dataset.photoId).then(source => {
        if (!image.isConnected || !validPhoto(source)) return;
        image.src = source;
        image.hidden = false;
        image.removeAttribute('data-photo-id');
      }).catch(() => { /* Leave unavailable photos hidden. */ });
    }
  }

  function questionCard(question, stage) {
    return '<section class="question-card' + (question.photo ? ' photo-question' : '') + '">' + (question.label ?
      '<p class="question-tag">' + safe(question.bonus ? 'Bonus · ' + question.label : question.label) + '<span>' + number(question.value) + ' pts' + (question.bonus ? ' wagered' : '') + '</span></p>' :
      '<p class="question-tag">' + engine.titles[stage] + '</p>') +
      '<h2>' + safe(question.text) + '</h2>' +
      (question.photo ? '<div class="question-photo">' + photoMarkup(question.photo) + '</div>' : '') +
      (question.answer ? '<div class="revealed-answer"><span>Answer</span><strong>' + safe(question.answer) + '</strong></div>' : '') +
      '</section>';
  }

  const gauntletRules = [
    'Study the photo for 12 seconds. When it disappears, write your team’s answers in 30 seconds.',
    'Each team has 30 seconds and up to three attempts. Write privately and reveal together with your partner. A match scores one point.',
    'Alternate teams and speakers. You have five seconds to give a valid answer nobody has used.'
  ];

  function sameBrainStatus(round, team) {
    if (round.matched[team]) return 'Matched';
    const attempts = round.attempts[team];
    if (attempts === engine.sameBrainAttempts) return 'No match';
    return round.phase === 'expired' ? 'Time’s up' : 'Attempt ' + (attempts + 1) + ' of ' + engine.sameBrainAttempts;
  }

  function gauntletScreen(round, teams) {
    const { index, phase } = round;
    const name = id => safe(teams.find(team => team.id === id)?.name);
    const tally = '<div class="gauntlet-tally">' + teams.map((team, i) =>
      '<span ' + tone(team.id) + '>' + safe(team.name) + '<b>' + round.points[i] + '</b></span>').join('') + '</div>';
    const status = ['Photo ', 'Prompt ', 'Heat '][index];
    const clock = round.deadline == null ? '' : '<strong class="gauntlet-clock" data-gauntlet-clock="' + round.deadline + '"></strong>';
    const photo = round.photo ? '<div class="gauntlet-image question-photo">' + photoMarkup(round.photo) + '</div>' : '';
    const questions = round.questions ? '<ol class="gauntlet-questions">' + round.questions.map(([prompt, answer]) =>
      '<li><span>' + safe(prompt) + '</span>' + (answer === undefined ? '' : '<strong>' + safe(answer) + '</strong>') +
      '</li>').join('') + '</ol>' : '';
    let body;
    if (phase === 'ready') {
      body = '<p>' + gauntletRules[index] + '</p>';
    } else if (phase === 'complete') {
      body = '<h3>' + (round.winner == null ? 'Draw' : name(round.winner) + ' wins the point') + '</h3>' + tally;
    } else if (index === 0) {
      body = (phase === 'viewing' ? '<p class="gauntlet-live-prompt">Study the photo</p>' :
        phase === 'scoring' ? '<p>Pens down</p>' : phase === 'review' ? '<p>Answers</p>' : '<p>Write one set of answers per team</p>') +
        photo + questions + (phase === 'review' ? tally : '');
    } else if (index === 1) {
      body = '<h3>' + safe(round.prompt) + '</h3>' + (phase === 'review' ? tally :
        (phase === 'expired' ? '<p>Pens down</p>' : '') + '<div class="gauntlet-tally">' +
        teams.map((team, i) => '<span ' + tone(team.id) + '>' + safe(team.name) + '<b>' +
          sameBrainStatus(round, i) + '</b></span>').join('') + '</div>');
    } else {
      body = '<h3>' + safe(round.prompt) + '</h3>' + (phase === 'review' ? '<p>' + name(round.heatWinner) + ' wins the heat</p>' + tally :
        '<p>' + name(round.team) + ' · Player ' + round.speaker + (phase === 'expired' ? ' · Time' : '') + '</p>');
    }
    return '<section class="gauntlet-screen gauntlet-' + index + (round.photo ? ' with-photo' : '') +
      '" data-gauntlet-phase="' + phase + '"><div class="gauntlet-title"><span>Game ' + (index + 1) + ' of ' + engine.gauntletNames.length +
      (phase !== 'complete' ? ' · ' + status + (round.step + 1) : '') + '</span><h2>' + engine.gauntletNames[index] +
      '</h2></div>' + body + clock + '</section>';
  }

  function awardScreen(view) {
    const index = view.awardIndex ?? 0;
    const team = view.placements?.[index];
    const award = awards[index];
    if (!team || !award) return summary(view, true);

    const members = team.members?.length ? team.members.join(' & ') : team.name;
    const teamLabel = team.name === members ? '' : '<p class="award-team">' + safe(team.name) + '</p>';
    return '<section class="welcome-screen award-screen award-' + (index + 1) + '">' +
      '<div class="welcome-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="award-content"><h2>' + award.title + '</h2>' + teamLabel +
      '<strong class="award-names">' + safe(members) + '</strong>' +
      '<p class="award-caption">' + award.caption + '</p></div></section>';
  }

  function summary(view, animate = false) {
    const { results, winner, placements = [] } = view;
    const places = ['1st', '2nd', '3rd', '4th'];
    const leaderboard = '<ol class="leaderboard" aria-label="Final placing">' + placements.map((team,index) =>
      '<li style="--reveal:' + ((placements.length - 1 - index) * .68 + .22) + 's;--team:' + colors[team.id] + '">' +
      '<span class="leaderboard-place">' + places[index] + '</span><strong>' + safe(team.name) + '</strong></li>'
    ).join('') + '</ol>';
    if (animate) {
      const confetti = Array.from({ length: 24 }, (_, index) =>
        '<i style="--x:' + ((index * 37 + 7) % 100) + '%;--fall:' + (2.1 + (index % 8) * .17) +
          's;--drift:' + ((index % 2 ? -1 : 1) * (32 + (index % 5) * 15)) + 'px;--spark:' +
          ['#ffd86b','#9d7eff','#fa829c','#79e8d2'][index % 4] + '"></i>').join('');
      return '<section class="winner finale-tv"><div class="finale-confetti" aria-hidden="true">' + confetti +
        '</div><div class="winner-icon">' + logos.trophy + '</div><h2>Final leaderboard</h2>' + leaderboard +
        '<p class="finale-champion"><span>Games Night champions</span><strong>' + safe(winner) + '</strong></p></section>';
    }
    return '<section class="winner"><div class="winner-icon">' + logos.trophy + '</div><p class="eyebrow">Games Night champions</p><h2>' + safe(winner) +
      '</h2>' + leaderboard + '<div class="final-results">' + [...results].reverse().map(result =>
        '<article><h3>' + safe(result.title) + '</h3>' + result.teams.map(team =>
          '<div><span>' + safe(team.name) + '</span><strong>' + number(team.score) + '</strong></div>'
        ).join('') + '</article>'
      ).join('') + '</div></section>';
  }

  function welcomeScreen(teams, upcoming = false) {
    return '<section class="welcome-screen"><div class="welcome-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<h2 class="welcome-title"><span>Welcome to</span><strong>SSS</strong></h2>' +
      (teams.length ? '<p>Meet the teams</p>' : upcoming ? '<p>The team reaping is next</p>' : '<p>Waiting for the host</p>') + '<div class="welcome-teams">' + teams.map((team,index) =>
        '<article style="--team:' + colors[team.id] + ';--team-in:' + (index * 110 + 620) +
        'ms"><span>' + safe(initials(team.name)) + '</span><strong>' + safe(team.name) + '</strong></article>'
      ).join('') + '</div></section>';
  }

  function reapingScreen(draw) {
    const status = !draw.total ? 'Players are being entered.' :
      draw.drawn.length === draw.total ? 'Teams are set.' : 'Drawing team ' + (draw.drawn.length + 1) + ' of ' + draw.total;
    return '<section class="reaping-screen"><p class="eyebrow">Team draw</p><h2>The Reaping</h2><p>' + status +
      '</p><div class="reaping-teams">' + draw.drawn.map((team,index) =>
        '<article class="reaping-team' + (index === draw.drawn.length - 1 ? ' newest' : '') + '" ' + tone(team.id) + '>' +
        '<span>Team ' + (team.id + 1) + (team.members.length === 1 ? ' · Solo' : '') + '</span><strong>' +
        safe(team.members.join(' & ')) + '</strong></article>'
      ).join('') + '</div></section>';
  }

  function reapingControls() {
    const draw = state.reaping;
    if (!draw.plan) {
      return '<section class="card control-card"><div class="card-heading"><div><h2>Player pools</h2><p>Enter one name per line. Up to eight players in total.</p></div></div>' +
        '<form id="reaping-form" class="reaping-form">' + ['female','male'].map(pool =>
          '<label class="field"><span>' + (pool === 'female' ? 'Female pool' : 'Male pool') +
          '</span><textarea name="' + pool + '" rows="4" spellcheck="false" placeholder="One name per line">' +
          safe(state.roster?.[pool].join('\n')) + '</textarea></label>'
        ).join('') + '<p id="reaping-error" class="family-feedback" role="alert"></p>' +
        '<button type="submit" class="button primary wide">Prepare the draw</button></form></section>';
    }
    const complete = draw.shown === draw.plan.length;
    const drawing = pendingDraw === draw;
    return '<section class="card control-card"><div class="card-heading"><div><h2>' +
      (complete ? 'Draw complete' : 'Ready to draw') + '</h2><p>' +
      (complete ? 'Introduce the prizes before Fermi.' : 'Reveal the teams one at a time on TV.') + '</p></div></div>' +
      (complete ? button('Introduce prizes', 'prize-intro-next', { variant: 'primary wide' }) :
        button((drawing ? 'Drawing team ' : 'Draw team ') + (draw.shown + 1), 'reap-team',
          { variant: 'primary wide', disabled: drawing })) + '</section>';
  }

  function boardPicker(view) {
    return view.picker ? '<p class="opener-note">' + safe(view.picker) +
      (view.openingTeam ? ' picks the first clue' : ' picks next') + '</p>' : '';
  }

  function categoryIntroScreen(view) {
    const { revealed, total } = view.categoryIntro;
    const latest = revealed.at(-1);
    const earlier = revealed.slice(0, -1);
    return '<section class="welcome-screen category-intro"><div class="welcome-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="category-intro-content"><p>' + safe(engine.stages[view.stage]) + '</p>' +
      '<h2>' + safe(latest ?? 'Categories') + '</h2>' +
      (latest ? '<p class="category-intro-progress">Category ' + revealed.length + ' of ' + total + '</p>' : '') +
      (earlier.length ? '<ul>' + earlier.map(name => '<li>' + safe(name) + '</li>').join('') + '</ul>' : '') +
      '</div></section>';
  }

  function prizeIntroScreen(prize) {
    const content = prize.index === -1 ? '<h2>Tonight’s Prizes</h2>' :
      '<p>' + safe(prize.place) + '</p><h2>' + safe(prize.prize) + '</h2>';
    return '<section class="welcome-screen category-intro prize-intro prize-' + (prize.index + 1) + '">' +
      '<div class="welcome-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="category-intro-content">' + content + '</div></section>';
  }

  function lineupScreen({ steps }) {
    const items = steps.map(({ title, detail }, index) =>
      '<li' + (index === steps.length - 1 ? ' class="lineup-new"' : '') + '><strong>' + safe(title) +
      '</strong><span>' + safe(detail) + '</span></li>').join('');
    return '<section class="welcome-screen lineup-screen"><div class="welcome-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<h2>Tonight’s Lineup</h2><ol class="lineup-steps">' + items + '</ol></section>';
  }

  function eliminationScreen(view) {
    const { round, next, scores, eliminated } = view.elimination;
    const revealed = eliminated != null;
    const departing = revealed ? scores.find(team => team.id === eliminated) : null;
    return '<section class="elimination-screen' + (revealed ? ' is-revealed' : '') + '"><p class="eyebrow">' + safe(round) +
      '</p><h2>Final standings</h2><ol aria-label="Round standings">' + scores.map((team,index) => {
        const status = !revealed ? '' : team.id === eliminated ? 'Eliminated' : 'Advances';
        return '<li class="' + (status ? status.toLowerCase() : '') + '" ' + tone(team.id) + '><span class="cut-position">' +
          (index + 1) + '</span><strong>' + safe(team.name) + '</strong><span class="cut-score">' + number(team.score) +
          '</span>' + (status ? '<span class="cut-status">' + status + '</span>' : '') + '</li>';
      }).join('') + '</ol>' + (departing ? '<p class="elimination-outcome">' + safe(departing.name) +
        ' is eliminated. The other teams advance to ' + safe(next) + '.</p>' : '<p class="elimination-suspense">Who goes through?</p>') + '</section>';
  }

  function estimateScreen(view) {
    const estimate = view.estimate;
    const teamName = id => view.teams.find(team => team.id === id)?.name;
    const opening = estimate.purpose === 'opening';
    const title = opening ? 'Fermi game' : 'Score tiebreaker';
    const description = opening ? 'Closest to the benchmark picks first. The rest follow in order of distance.' :
      estimate.purpose === 'elimination' ? 'Closest guesses stay in. The furthest team is eliminated.' : 'Closest guess wins.';
    const ordered = opening && estimate.openingGroups && !estimate.deciding.length ? estimate.openingGroups.flat() : null;
    const outcome = ordered ?
      '<p class="estimate-status">Opening order</p><ol class="opening-order" aria-label="Opening order">' +
      ordered.map((id,index) => '<li><span>' + (index + 1) + '</span><strong>' + safe(teamName(id)) + '</strong></li>').join('') + '</ol>' :
      estimate.rows && estimate.deciding.length > 1 ?
        '<p class="estimate-status">Same distance. Another question for ' + safe(estimate.deciding.map(teamName).join(', ')) + '.</p>' :
        estimate.rows ? '<p class="estimate-status">' + (estimate.purpose === 'elimination' ?
          'Tiebreaker complete' : safe(teamName(estimate.deciding[0])) + ' wins the Gauntlet.') + '</p>' : '';
    return '<section class="estimate-screen"><p class="eyebrow">' + title + '</p><h2>' + safe(estimate.prompt) + '</h2>' +
      (estimate.rows ? '<div class="estimate-result"><p class="estimate-target"><span>Benchmark</span><strong>' + number(estimate.target) +
        '</strong></p><p>' + safe(estimate.explanation) + '</p><ol aria-label="Guesses ordered by distance">' +
        estimate.rows.map(row => '<li><strong>' + safe(teamName(row.id)) + '</strong><span>' + number(row.guess) +
          '</span><small>' + number(row.distance) + ' away</small></li>').join('') + '</ol>' +
        outcome + '</div>' :
        '<p>' + description + '</p><div class="estimate-contenders">' + estimate.teams.map(id =>
          '<span ' + tone(id) + '>' + safe(teamName(id)) + '</span>').join('') + '</div>') + '</section>';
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

    let screenSignature;
    function render(view) {
      const photo = view?.preview?.question?.photo || view?.preview?.gauntlet?.photo || view?.gauntlet?.photo || (!view?.phone && view?.question?.photo);
      frame.className = 'tv-layout' + (photo ? ' tv-photo-view' : '');
      if (!view) {
        frame.innerHTML = '<div class="tv-body tv-opening">' + welcomeScreen([]) + '</div>';
        return;
      }
      const stage = view.stage;
      if (view.preview) {
        screenSignature = undefined;
        frame.innerHTML = '<header class="tv-heading"><div class="brand-mark">G</div><h1>Dev preview</h1></header>' +
          '<div class="tv-body">' + (view.preview.gauntlet ? gauntletScreen(view.preview.gauntlet, view.preview.teams) :
            questionCard(view.preview.question, view.preview.stage)) + '</div>';
        hydratePhotos(frame);
        tickClocks();
        return;
      }
      if (stage === 0 && view.board && !view.board.used.length && !view.question && !view.bonusPending && !view.openingTeam) {
        view = { ...view, welcome: true };
      }
      const signature = stage === 4 ? JSON.stringify(['finale', view.awardIndex, view.placements ?? [view.winner]]) :
        view.lineup ? JSON.stringify(['lineup', view.lineup]) :
        view.prizeIntro ? JSON.stringify(['prize-intro', view.prizeIntro]) :
        view.categoryIntro ? JSON.stringify(['category-intro', stage, view.categoryIntro, view.teams]) :
        view.welcome ? JSON.stringify(['welcome']) : view.reaping ? JSON.stringify(['reaping', view.reaping]) :
        view.elimination ? JSON.stringify(['elimination', view.elimination]) : undefined;
      if (signature && signature === screenSignature) return;
      screenSignature = signature;
      const subtitle = view.welcome || view.reaping || view.prizeIntro || view.estimate || view.elimination ? '' : stage < 2 ? 'Round ' + (stage + 1) : view.total ? 'Question ' + view.position + ' of ' + view.total : '';
      let body;
      if (stage === 4) {
        body = awardScreen(view);
      } else if (view.phone) {
        body = phoneCard(view.phone, false);
      } else if (view.elimination) {
        body = eliminationScreen(view);
      } else if (view.estimate) {
        body = estimateScreen(view);
      } else if (view.lineup) {
        body = lineupScreen(view.lineup);
      } else if (view.prizeIntro) {
        body = prizeIntroScreen(view.prizeIntro);
      } else if (view.reaping) {
        body = reapingScreen(view.reaping);
      } else if (view.welcome) {
        body = welcomeScreen([], true);
      } else if (view.categoryIntro) {
        body = categoryIntroScreen(view);
      } else if (view.bonusPending) {
        body = '<section class="tv-wait"><h2>Bonus clue</h2><p>Place your wager.</p></section>';
      } else if (view.question) {
        body = questionCard(view.question, stage);
      } else if (view.gauntlet) {
        body = gauntletScreen(view.gauntlet, view.teams);
      } else if (view.board) {
        body = boardPicker(view) + makeBoard(view.board.categories, stage, view.board.used, false);
      } else if (view.family) {
        const family = view.family;
        body = '<section class="tv-survey"><h2>' + safe(family.prompt) + '</h2>' + (family.entries ?
          familyBoard(view.teams, family.entries) : familyClock(family.deadline) ||
          '<p class="family-instruction">Each team writes down one answer.</p>') + '</section>';
      } else {
        body = '<section class="tv-wait"><h2>Get ready</h2><p>Question ' + view.position + ' of ' + view.total + '</p></section>';
      }

      if (view.welcome || view.lineup || view.prizeIntro?.index === -1) {
        frame.innerHTML = '<div class="tv-body tv-opening">' + body + '</div>';
        return;
      }
      frame.innerHTML = '<header class="tv-heading"><div class="brand-mark">G</div><h1>' + (view.welcome ? 'Welcome' : view.reaping ? 'The Reaping' : view.prizeIntro ? 'Prizes' : view.elimination ? 'Elimination' : view.estimate ? 'Fermi game' : engine.titles[stage] ?? 'Games Night') +
        '</h1>' + (subtitle ? '<span>' + subtitle + '</span>' : '') + '</header><div class="tv-body">' + body + '</div>' +
        (stage < 4 && !view.welcome && !view.reaping && !view.prizeIntro && !view.estimate && !view.elimination ? '<footer class="tv-scores">' + view.teams.map(team =>
          '<div class="tv-team' + (view.selected === team.id ? ' is-selected' : '') + '" ' + tone(team.id) + '><span>' + safe(team.name) +
          '</span><strong>' + number(team.score) + '</strong>' + (view.selected === team.id ? '<small>Buzzed in</small>' : '') + '</div>'
        ).join('') + '</footer>' : '');
      hydratePhotos(frame);
      tickClocks();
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
  function upgradeState(game) {
    const challenges = game.content.gauntletChallenges;
    const round = game.gauntletPlay;
    if (challenges?.charades && round?.index > 0) {
      // Saved five-game finals numbered Same Brain and Last Word as 3 and 4.
      game.gauntletPlay = round.index > 2 ? { ...round, index: round.index - 2 } : engine.newGauntlet(1);
    }
    const challenge = game.gauntletPlay;
    // An in-progress prompt from the untimed version starts again with a clock.
    if (challenge?.index === 1 && challenge.phase === 'play' && challenge.deadline == null) challenge.phase = 'ready';
    game.content.gauntletChallenges = engine.upgradeGauntletChallenges(challenges);
    if (game.stage === 3 && game.active.length === 2 && !game.presented && !game.current && !game.estimate &&
        game.active.every(id => game.scores[id] === 0)) {
      game.gauntletPlay ??= engine.newGauntlet();
    }
    if (game.stage > 1 && game.phone) game.phone = null;
    const freshBoard = game.stage === 0 && !game.clue && !game.used.length && game.openingTeam == null;
    if (game.estimate?.purpose === 'opening' && !game.estimate.openingGroups) game.estimate = null;
    if (freshBoard || game.welcome === undefined) game.welcome = freshBoard;
    if (game.stage === 0 && !game.clue && !game.used.length) {
      game.content.rounds = game.content.rounds.map((round, roundIndex) => round.map((category, column) => {
        const previous = window.previousSampleRounds[roundIndex][column];
        const preset = window.sampleGames.rounds[roundIndex][column];
        if (category.name !== previous.name) return category;
        return {
          name: preset.name,
          clues: category.clues.map((clue, row) => {
            const [question, answer] = previous.clues[row];
            return clue[0] === question && clue[1] === answer ? [...preset.clues[row], ...clue.slice(2)] : clue;
          })
        };
      }));
    }
    const questions = game.content.family;
    if (game.stage < 2 && questions.every((item, index) => item.prompt === window.previousSampleFamily[index])) {
      game.content.family = engine.clone(window.sampleGames.family);
    }
    return game;
  }
  upgradeState(state);
  const uploadedSheets = new Map();
  const builtInSheets = new Map();
  const sheetKey = ({ archive, prompt }) => JSON.stringify(
    archive ? [archive.date, archive.dive, archive.number] : [prompt.trim()]
  );

  function builtInSheet(question) {
    if (question.useBuiltInBank === false) return undefined;
    const key = sheetKey(question);
    const entry = window.familyKrillionBanks?.[key];
    if (!entry) return undefined;
    if (!builtInSheets.has(key)) builtInSheets.set(key, { count: entry.count, lookup: engine.parseAnswerSheet(entry.text) });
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
  const soundKey = 'games-night.sound-muted.v1';
  let muted = read(soundKey, false);
  let audioContext;
  let cueVolume;
  let audioResume;
  let phoneBuffer;
  let phoneMusic;
  let welcomePlayed = false;
  let openingVoices = [];
  let awardVoices = [];
  const cues = {
    welcome: [
      [0,220,.16,'sine',.08],[.2,440,.1],[.4,523.25,.1],[.6,659.25,.18],
      [.8,220,.16,'sine',.08],[1,587.33,.1],[1.2,523.25,.1],[1.4,440,.18],
      [1.6,196,.16,'sine',.08],[1.8,493.88,.1],[2,587.33,.1],[2.2,783.99,.18],
      [2.4,196,.16,'sine',.08],[2.6,659.25,.1],[2.8,587.33,.1],[3,493.88,.18],
      [3.2,174.61,.16,'sine',.08],[3.4,440,.1],[3.6,523.25,.1],[3.8,698.46,.18],
      [4,174.61,.16,'sine',.08],[4.2,659.25,.1],[4.4,523.25,.1],[4.6,440,.18],
      [4.8,164.81,.16,'sine',.08],[5,415.3,.1],[5.2,493.88,.1],[5.4,659.25,.16],
      [5.6,329.63,.15],[5.8,415.3,.15],[6,493.88,.15],
      [6.2,220,.46,'sine',.07],[6.2,440,.44],[6.2,523.25,.42,'triangle',.045],[6.2,659.25,.42,'triangle',.045]
    ],
    reaping: [
      [0,110,.74,'triangle',.10],[.18,220,.26],[.54,261.63,.34],
      [.9,110,.66,'triangle',.10],[1.12,293.66,.25],[1.46,261.63,.3],
      [1.8,87.31,.7,'triangle',.10],[2,220,.24],[2.33,261.63,.26],
      [2.7,82.41,.65,'triangle',.10],[2.85,207.65,.22],[3.16,329.63,.54]
    ],
    reapingRoll: [
      [0,98,.23,'triangle',.10],[.22,110,.16],[.4,123.47,.14],[.55,130.81,.12],
      [.68,146.83,.11],[.79,164.81,.12],[.91,196,.14],[.91,293.66,.15,'triangle',.06]
    ],
    draw: [[0,392,.2],[.11,523.25,.26],[.11,659.25,.24]],
    prizeTitle: [[0,261.63,.24,'sine'],[.2,392,.22],[.42,523.25,.33],[.42,659.25,.33,'sine']],
    prizeWinner: [
      [0,130.81,.65,'sine',.09],[0,523.25,.2],[.22,659.25,.18],[.44,783.99,.22],
      [.71,1046.5,.34],[1.12,783.99,.16],[1.29,1046.5,.18],
      [1.5,261.63,.88,'sine',.09],[1.5,523.25,.84],[1.5,659.25,.83],
      [1.5,1046.5,.86],[1.66,1567.98,.5,'sine',.034]
    ],
    prizeSecond: [
      [0,392,.17],[.19,493.88,.17],[.38,587.33,.24],
      [.66,196,.53,'sine',.065],[.66,493.88,.48],[.66,783.99,.52]
    ],
    prizeThird: [[0,659.25,.16,'sine'],[.17,523.25,.14,'sine'],[.34,783.99,.28,'sine']],
    prizeFourth: [
      [0,98,.36,'sine',.095],[.18,196,.22],[.45,207.65,.28],
      [.81,103.83,.58,'sine',.09],[.81,277.18,.46,'sine',.05]
    ],
    lineupFermi: [[0,392,.14,'sine'],[.15,587.33,.16],[.32,880,.30,'sine']],
    lineupJeopardy: [[0,261.63,.16],[.17,392,.16],[.35,523.25,.34],[.35,659.25,.32]],
    lineupJeopardyTwo: [[0,293.66,.13],[.14,440,.13],[.28,587.33,.16],[.46,880,.35],[.46,739.99,.30]],
    lineupFamily: [[0,349.23,.13],[.13,523.25,.12],[.27,440,.13],[.41,587.33,.15],[.57,698.46,.28]],
    lineupGauntlet: [[0,110,.22,'triangle'],[.24,130.81,.18],[.44,164.81,.19],[.65,220,.40],[.65,329.63,.37]],
    lineupAwards: [[0,392,.16],[.17,523.25,.18],[.36,659.25,.18],[.55,783.99,.44],[.55,1046.5,.44,'sine']],
    fermi: [[0,329.63,.12],[.13,392,.12],[.26,587.33,.24]],
    fermiRoll: [[0,96,.085],[.1,103,.08],[.19,101,.075],[.27,113,.07],[.34,110,.06],[.4,124,.06],[.46,118,.05],[.51,138,.1]],
    jeopardy: [[0,261.63,.15],[.15,392,.15],[.31,523.25,.3],[.31,659.25,.3]],
    jeopardyTwo: [[0,293.66,.13],[.14,440,.13],[.28,587.33,.14],[.42,739.99,.3]],
    family: [[0,293.66,.12],[.11,369.99,.12],[.23,440,.17],[.43,587.33,.31]],
    flashMemory: [[0,523.25,.14],[.13,659.25,.15],[.26,783.99,.31]],
    sameBrain: [[0,392,.16],[.19,392,.16],[.38,523.25,.28],[.38,659.25,.28]],
    lastWord: [[0,220,.1],[.1,293.66,.11],[.21,392,.12],[.33,440,.27]],
    bonus: [[0,523.25,.15],[.09,659.25,.19],[.19,783.99,.22],[.31,1046.50,.38],[.31,1318.51,.29]],
    clue: [[0,440,.09],[.08,587.33,.18]],
    category: [[0,698.46,.14],[.09,1046.5,.29],[.09,1396.91,.2,'sine',.035]],
    correct: [[0,659.25,.13],[.085,830.61,.15],[.18,987.77,.26]],
    incorrect: [[0,246.94,.14],[.11,185,.23]],
    reveal: [[0,587.33,.16],[.12,739.99,.21],[.12,880,.23,'sine',.055]],
    phonePickup: [[0,587.33,.11],[.11,880,.18]],
    phoneTimeout: [[0,174.61,.23]],
    write: [[0,783.99,.24],[.018,1174.66,.17]],
    pass: [[0,660,.035]],
    tick: [[0,1150,.034]],
    pens: [[0,147,.22],[.23,110,.16]],
    cutoff: [[0,329.63,.15],[.13,392,.14],[.27,523.25,.32],[.68,293.66,.17],[.84,246.94,.17],[1,196,.31]],
    runnerUp: [[0,392,.16],[.18,523.25,.16],[.36,659.25,.20],[.61,783.99,.5],[.61,523.25,.43,'sine']],
    consolation: [[0,392,.19],[.2,349.23,.17],[.4,293.66,.18],[.63,196,.26,'sine'],[.86,523.25,.24]],
    lastPlace: [[0,349.23,.32],[.35,311.13,.33],[.72,261.63,.38],[1.15,174.61,.66,'sine'],[1.15,207.65,.64,'sine',.04]],
    winnerBuild: [
      [0,130.81,.68,'sine',.075],[.08,261.63,.22],[.38,392,.25],[.72,523.25,.29],
      [.9,146.83,.72,'sine',.065],[1,349.23,.23],[1.28,440,.23],[1.58,587.33,.25],
      [1.8,196,.76,'sine',.065],[1.86,392,.16],[2.05,493.88,.16],[2.24,587.33,.16],[2.42,783.99,.23]
    ],
    winner: [
      [0,130.81,.95,'sine',.085],[0,261.63,.75,'triangle',.047],[0,523.25,.55],
      [0,659.25,.61,'triangle',.047],[0,1046.5,.55,'triangle',.044],
      [.53,783.99,.29],[.85,880,.34],[1.2,987.77,.33],[1.56,1046.5,.38],[1.9,783.99,.19],
      [2.1,1046.5,1.12],[2.1,659.25,1.2,'triangle',.045],
      [2.1,523.25,1.25,'triangle',.04],[2.1,130.81,1.25,'sine',.068]
    ]
  };
  const gauntletCues = ['flashMemory', 'sameBrain', 'lastWord'];
  const prizeCues = ['prizeTitle', 'prizeWinner', 'prizeSecond', 'prizeThird', 'prizeFourth'];
  const lineupCues = ['lineupFermi', 'lineupJeopardy', 'lineupJeopardyTwo', 'lineupFamily', 'lineupGauntlet', 'lineupAwards'];
  const openingCues = new Set(['welcome', 'reaping', 'reapingRoll', ...prizeCues, ...lineupCues]);
  const awardCues = new Set(['winnerBuild', ...awards.map(award => award.cue)]);
  const phoneTrackSeconds = 60;

  function unlockSound() {
    if (muted) return;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!audioContext) {
        audioContext = new Audio();
        cueVolume = audioContext.createGain();
        cueVolume.connect(audioContext.destination);
      }
      if (audioContext.state !== 'running' && !audioResume) {
        audioResume = audioContext.resume().catch(() => {}).finally(() => { audioResume = null; });
      }
    } catch {
      // The game remains playable when the browser has no audio output.
    }
  }

  function playCue(cue) {
    if (muted || !cueVolume) return;
    if (cue === 'welcome' && (!state.welcome || state.reaping)) return;
    if (cue === 'reaping' && (!state.reaping || state.estimate)) return;
    if (prizeCues.includes(cue) && (state.estimate || state.reaping?.lineupStep != null || cue !== prizeCues[state.reaping?.prizeIndex + 1])) return;
    if (lineupCues.includes(cue) && (state.estimate || cue !== lineupCues[state.reaping?.lineupStep - 1])) return;
    if (audioContext.state !== 'running') {
      if (cue !== 'tick') audioResume?.then(() => { if (audioContext.state === 'running') playCue(cue); });
      return;
    }
    const click = cue === 'tick' || cue === 'pass';
    const buzzer = cue === 'pens';
    const start = audioContext.currentTime + .01;
    const opening = openingCues.has(cue);
    if (opening) stopOpeningCue();
    cues[cue].forEach(([offset, pitch, duration, voice = 'triangle', level]) => {
      const tone = audioContext.createOscillator();
      const volume = audioContext.createGain();
      const time = start + offset;
      tone.type = buzzer ? 'square' : voice;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0, time);
      volume.gain.linearRampToValueAtTime(level ?? (click ? .023 : buzzer ? .045 : .075), time + (click ? .002 : .012));
      volume.gain.exponentialRampToValueAtTime(.001, time + duration);
      tone.connect(volume);
      volume.connect(cueVolume);
      tone.start(time);
      tone.stop(time + duration + .01);
      if (opening) openingVoices.push(tone);
      if (awardCues.has(cue)) awardVoices.push(tone);
    });
  }

  function stopOpeningCue() {
    openingVoices.forEach(voice => voice.stop());
    openingVoices = [];
  }

  function stopAwardCue() {
    awardVoices.forEach(voice => voice.stop());
    awardVoices = [];
  }

  function playAwardCue() {
    const index = state.awardIndex ?? 0;
    const result = state.results.at(-1);
    const stillShowing = () => state.stage === 4 && (state.awardIndex ?? 0) === index && state.results.at(-1) === result;
    if (muted || !awards[index]) return;
    if (audioContext?.state !== 'running') {
      audioResume?.then(() => { if (stillShowing() && audioContext.state === 'running') playAwardCue(); });
      return;
    }
    if (index !== 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      playCue(awards[index].cue);
      return;
    }
    playCue('winnerBuild');
    setTimeout(() => { if (stillShowing()) playCue('winner'); }, 2700);
  }

  function makePhoneSoundtrack() {
    const sampleRate = 24000;
    const buffer = audioContext.createBuffer(1, phoneTrackSeconds * sampleRate, sampleRate);
    const samples = buffer.getChannelData(0);
    const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
    function addNote(offset, pitch, duration, level, attack = .016, release = .15) {
      const start = Math.round(offset * sampleRate);
      const stop = Math.min(samples.length, start + Math.round(duration * sampleRate));
      for (let i = start; i < stop; i++) {
        const time = (i - start) / sampleRate;
        const envelope = Math.min(1, time / attack, (stop - i) / (sampleRate * release));
        const phase = 2 * Math.PI * pitch * time;
        samples[i] += level * envelope * (.85 * Math.sin(phase) + .15 * Math.sin(phase * 2));
      }
    }

    const chords = [
      [45,57,60,64,67,69,72], [41,57,60,65,69,72,77], [48,55,60,64,67,72,76],
      [43,55,59,62,67,71,74], [38,57,62,65,69,72,77], [40,56,59,64,68,71,76]
    ];
    const sections = [
      { progression: [0,1,2,3,0], notes: [0,2,1,3,2,1] },
      { progression: [1,0,4,3,5], notes: [1,2,3,2,4,2] },
      { progression: [0,4,1,2,5], notes: [2,3,1,4,3,2] },
      { progression: [0,1,4,5,5], notes: [1,3,2,4,2,3,1,4,2,5,3,4] }
    ];
    sections.forEach(({ progression, notes }, section) => {
      const spacing = 3 / notes.length;
      progression.forEach((chord, bar) => {
        const [bass, ...keys] = chords[chord];
        const start = (section * progression.length + bar) * 3;
        addNote(start, frequency(bass), 1.3, .045, .025, .23);
        addNote(start + 1.5, frequency(bass + 12), 1.3, .03, .025, .23);
        notes.forEach((note, i) => {
          addNote(start + i * spacing, frequency(keys[note]), spacing * .78, i % 2 ? .044 : .055);
        });
      });
    });
    for (let second = 1; second < phoneTrackSeconds; second++) {
      addNote(second, second >= 50 ? 1440 : 1150, .043, .11, .002, .04);
    }
    return buffer;
  }

  function stopPhoneMusic() {
    if (!phoneMusic) return;
    phoneMusic.source.stop();
    phoneMusic = null;
  }

  function syncPhoneMusic(phone, now) {
    if (!phone || phone.ends <= now || muted || audioContext?.state !== 'running') {
      stopPhoneMusic();
      return;
    }
    if (phoneMusic?.deadline === phone.ends) return;
    stopPhoneMusic();

    phoneBuffer ??= makePhoneSoundtrack();
    const seconds = Math.min(phoneTrackSeconds, (phone.ends - Date.now()) / 1000);
    if (seconds <= 0) return;
    const source = audioContext.createBufferSource();
    source.buffer = phoneBuffer;
    source.connect(cueVolume);
    const start = audioContext.currentTime;
    source.start(start, phoneTrackSeconds - seconds);
    source.stop(start + seconds);
    phoneMusic = { source, deadline: phone.ends };
    source.onended = () => {
      if (phoneMusic?.source === source) phoneMusic = null;
      source.disconnect();
    };
  }

  function playWelcomeCue(replay = false) {
    if (muted || !state.welcome || state.reaping || (welcomePlayed && !replay)) return;
    welcomePlayed = true;
    playCue('welcome');
  }

  const modal = document.createElement('dialog');
  document.body.append(modal);

  let devPreview = null;
  let devGauntlet = null;
  let devSelection = '0:0:0';
  let pendingEstimate;
  let pendingDraw;
  let lastDeadline;
  let lastSeconds;

  onFamilyTimeUp = () => { if (!devPreview) playCue('pens'); };
  onCountdown = now => {
    const phone = devPreview ? null : state.phone;
    syncPhoneMusic(phone, now);
    const deadline = devPreview ? devGauntlet?.gauntletPlay.deadline :
      phone?.ends ?? state.gauntletPlay?.deadline ?? state.familyDeadline;
    const seconds = deadline == null ? 0 : secondsLeft(deadline, now);
    if (deadline === lastDeadline && seconds < lastSeconds) {
      if (phone && seconds === 0) playCue('phoneTimeout');
      else if (!phone && seconds > 0) playCue('tick');
    }
    lastDeadline = deadline;
    lastSeconds = seconds;
  };

  function broadcast() {
    const view = devPreview ? { preview: devPreview } : engine.audience(state);
    if (view.stage === 4) view.awardIndex = state.awardIndex ?? 0;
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
    if (previous.stage !== 4 && state.stage === 4) state.awardIndex = 0;
    history.push(previous);
    if (history.length > 20) history.shift();
    message = '';
    persist();
    render();
    playTransitionCue(previous);
    return true;
  }

  function playTransitionCue(previous) {
    if (previous.stage !== 4 && state.stage === 4) {
      playAwardCue();
    } else if (state.gauntletPlay && state.gauntletPlay.index !== previous.gauntletPlay?.index) {
      playCue(gauntletCues[state.gauntletPlay.index]);
    } else if (state.stage > previous.stage && state.stage < 4) {
      playCue([null, 'jeopardyTwo', 'family', 'flashMemory'][state.stage]);
    } else if (previous.welcome && !state.welcome) {
      playCue('jeopardy');
    } else if (state.estimate?.purpose === 'opening' && !previous.estimate) {
      stopOpeningCue();
      playCue('fermi');
    } else if (!previous.reaping && state.reaping) {
      playCue('reaping');
    } else if (state.reaping?.prizeIndex !== previous.reaping?.prizeIndex && state.reaping?.prizeIndex != null) {
      playCue(prizeCues[state.reaping.prizeIndex + 1]);
    } else if (state.reaping?.lineupStep === 0 && previous.reaping?.lineupStep == null) {
      stopOpeningCue();
    } else if (state.reaping?.lineupStep > (previous.reaping?.lineupStep ?? 0)) {
      playCue(lineupCues[state.reaping.lineupStep - 1]);
    } else if (state.categoryIntro > (previous.categoryIntro ?? 0)) {
      playCue('category');
    } else if (!previous.clue && state.clue) {
      playCue(state.clue.bonus ? 'bonus' : 'clue');
    } else if (previous.clue?.bonus && previous.clue.wager === undefined && state.clue?.wager !== undefined) {
      playCue('clue');
    } else if (!previous.elimination?.revealed && state.elimination?.revealed) {
      playCue('cutoff');
    }
  }

  function undo() {
    if (!history.length) return;
    stopOpeningCue();
    stopAwardCue();
    const callsUsed = state.callsUsed;
    state = upgradeState(history.pop());
    state.callsUsed = callsUsed;
    engine.endCall(state);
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
    hydratePhotos(modal);
  }

  function openTv() {
    broadcast();
    if (tvWindow && !tvWindow.closed) {
      tvWindow.focus();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set('view', 'tv');
    tvWindow = window.open(url, 'gamesNightTV', 'popup,width=1280,height=800');
    message = tvWindow ? 'Move the TV window to your extended display.' : 'Allow pop-ups for this site, then open the TV display again.';
  }

  function devQuestions() {
    const content = state.content;
    const board = content.rounds.map((round, stage) => ({
      label: engine.stages[stage],
      clues: round.flatMap((category, column) => category.clues.map((pair, row) => ({
        id: [stage, column, row].join(':'), stage, pair,
        category: category.name, value: engine.value(stage, row),
        name: category.name + ' · ' + number(engine.value(stage, row))
      })))
    }));
    return [...board,
      {
        label: 'Family Krillion',
        clues: content.family.map(({ prompt }, index) => ({
          id: 'family:' + index, stage: 2, pair: [prompt], name: 'Question ' + (index + 1)
        }))
      },
      {
        label: 'Gauntlet challenges',
        clues: engine.gauntletNames.map((name, index) => ({ id: 'challenge:' + index, challenge: index, name }))
      },
      {
        label: 'Gauntlet spare trivia',
        clues: content.gauntlet.map((pair, index) => ({
          id: 'gauntlet:' + index, stage: 3, pair, name: 'Question ' + (index + 1)
        }))
      },
      {
        label: 'Fermi and tiebreakers',
        clues: [window.estimationQuestions.opening, ...window.estimationQuestions.ties].map((item, index) => ({
          id: 'fermi:' + index, stage: 0, category: 'Fermi',
          pair: [item.prompt, number(item.target) + ' · ' + item.explanation],
          name: index === 0 ? 'Opening estimate' : 'Tiebreaker ' + index
        }))
      }
    ];
  }

  function showDevQuestion(id, reveal = false) {
    const selected = devQuestions().flatMap(group => group.clues).find(clue => clue.id === id);
    if (!selected) return;
    devSelection = id;
    const revealButton = modal.querySelector('[data-action="dev-reveal"]');
    revealButton.hidden = selected.challenge !== undefined;
    if (revealButton.hidden) {
      devGauntlet = {
        stage: 3, teams: state.teams.length > 1 ? state.teams : [...state.teams, { id: 1, name: 'Team 2' }],
        active: state.active.length === 2 ? [...state.active] : [0, 1],
        scores: [0, 0, 0, 0], content: state.content, gauntletPlay: engine.newGauntlet(selected.challenge)
      };
      renderDevGauntlet();
      return;
    }
    devGauntlet = null;
    const [text, answer, cluePhoto, answerPhoto] = selected.pair;
    devPreview = {
      stage: selected.stage,
      question: { text, label: selected.value == null ? undefined : selected.category, value: selected.value,
        photo: reveal ? (answerPhoto ?? cluePhoto) : cluePhoto, answer: reveal ? answer : undefined }
    };
    const preview = modal.querySelector('.dev-preview');
    preview.innerHTML = questionCard(devPreview.question, devPreview.stage);
    hydratePhotos(preview);
    revealButton.disabled = !answer && !answerPhoto;
    revealButton.textContent = reveal ? 'Hide answer' : 'Reveal answer';
    revealButton.dataset.id = reveal ? 'hide' : 'show';
    broadcast();
  }

  function devModal() {
    const groups = devQuestions();
    if (!groups.some(group => group.clues.some(clue => clue.id === devSelection))) devSelection = groups[0].clues[0].id;
    const options = groups.map(group => '<optgroup label="' + safe(group.label) + '">' +
      group.clues.map(clue => '<option value="' + clue.id + '"' + (clue.id === devSelection ? ' selected' : '') + '>' +
        safe(clue.name) + '</option>').join('') + '</optgroup>').join('');
    showModal('Dev mode', '<div class="modal-body dev-tools"><label class="field"><span>Jump to a question</span>' +
      '<select data-field="dev-question">' + options + '</select></label><div class="dev-preview"></div>' +
      '<div class="editor-add">' + button('Reveal answer', 'dev-reveal', { variant: 'primary' }) +
      button('Open TV display', 'dev-open-tv', { variant: 'quiet' }) +
      button('Return to live game', 'dismiss', { variant: 'quiet' }) + '</div></div>', 'editor-dialog');
    showDevQuestion(devSelection);
  }

  modal.addEventListener('close', () => {
    if (!devPreview) return;
    devGauntlet = null;
    devPreview = null;
    broadcast();
  });

  function rankings() {
    return '<aside class="card scores-card"><div class="card-heading"><div><h2>Scoreboard</h2><p>' +
      state.active.length + (state.active.length === 1 ? ' team ' : ' teams ') + (state.stage === 4 ? 'in the finale' : 'in play') + '</p></div>' +
      '<div class="score-actions">' + button('Rename teams', 'rename-modal', { variant: 'quiet' }) +
      button('Adjust', 'score-modal', { variant: 'quiet', disabled: state.stage === 4 || Boolean(state.elimination) }) + '</div></div>' +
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
    if (stage === 4) return summary(view);
    if (view.elimination) return eliminationScreen(view);
    if (view.estimate) return estimateScreen(view);
    if (view.lineup) return lineupScreen(view.lineup);
    if (view.prizeIntro) return prizeIntroScreen(view.prizeIntro);
    if (view.gauntlet) return gauntletScreen(view.gauntlet, view.teams);
    if (view.reaping) return reapingScreen(view.reaping);
    if (view.categoryIntro) return categoryIntroScreen(view);
    if (view.welcome) {
      return welcomeScreen([], true) + '<div class="welcome-actions">' +
        button('Start team reaping', 'reap-start', { variant: 'primary' }) +
        button('Play welcome jingle', 'welcome-jingle', { variant: 'quiet' }) + '</div>';
    }
    if (stage < 2) {
      if (view.bonusPending) return '<div class="prompt-preview"><p class="eyebrow">Bonus clue</p><h3>Set a team’s wager before revealing the clue.</h3></div>';
      if (state.clue) return questionCard(view.question, stage);
      const remaining = 25 - state.used.length;
      return '<div class="card-heading"><div><h2>Clue board</h2><p>Select a point value to put the clue on TV.</p></div><span class="count">' +
        remaining + ' / 25 left</span></div>' + boardPicker(view) + makeBoard(view.board.categories, stage, view.board.used, true);
    }
    const total = stage === 2 ? state.content.family.length : state.content.gauntlet.length;
    const heading = '<div class="card-heading"><div><h2>Question ' + (state.current + 1) +
      '</h2><p>' + (stage === 2 ? 'Give each team time to write one answer.' : 'Select the team that buzzes in first.') +
      '</p></div><span class="count">' + (state.current + 1) + ' / ' + total + '</span></div>';
    if (stage === 3 && view.question) return heading + questionCard(view.question, stage);

    const prompt = stage === 2 ? state.content.family[state.current].prompt : state.content.gauntlet[state.current][0];
    return heading + '<div class="prompt-preview"><span class="eyebrow">' + (state.presented ? 'Live on TV' : 'Up next') +
      '</span><h3>' + safe(prompt) + '</h3>' +
      (!state.presented ? button(stage === 2 ? 'Show question & start 30s' : 'Show on TV', 'present', { variant: 'primary' }) : '') + '</div>' +
      (stage === 2 && view.family ? view.family.entries ? familyBoard(view.teams, view.family.entries) :
        familyClock(view.family.deadline, true) : '');
  }

  function teamButtons() {
    return '<div class="team-buttons">' + state.active.map(id => button(safe(state.teams[id].name), 'team', {
      id,
      variant: 'team-choice' + (state.selected === id ? ' chosen' : ''),
      disabled: state.tried.includes(id) || state.judged
    })).join('') + '</div>';
  }

  function judgeBox(answer) {
    return '<section class="card control-card"><div class="card-heading"><div><h2>Host controls</h2><p>' +
      (state.judged ? 'Score recorded.' : 'Select the team that buzzed in.') + '</p></div></div>' +
      '<div class="answer-preview"><span class="eyebrow">Host answer</span><strong>' + safe(answer) + '</strong></div>' +
      (state.clue?.bonus ? '<p>' + safe(state.teams[state.selected].name) + ' wagered ' + number(state.clue.wager) + ' points.</p>' : teamButtons()) + '<div class="judging">' +
      button('Correct', 'correct', { variant: 'correct', disabled: state.selected === null || state.judged }) +
      button('Incorrect', 'incorrect', { variant: 'incorrect', disabled: state.selected === null || state.judged }) +
      '</div>' + button(state.showAnswer ? 'Answer shown on TV' : 'Reveal answer on TV', 'reveal-answer', { variant: 'quiet wide', disabled: state.showAnswer }) +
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
    const uploaded = uploadedSheets.get(sheetKey(question));
    const builtIn = uploaded ? undefined : builtInSheet(question);
    const status = uploaded ? number(uploaded.size) + ' lookup terms from your answer sheet.' :
      builtIn ? number(builtIn.count) + ' distinct answers · ' + number(builtIn.lookup.size) + ' entries including aliases.' :
        'Enter points yourself or load a scored answer sheet.';
    return '<div class="family-sources">' + link +
      '<p class="family-feedback" role="status">' + status + '</p>' +
      button(uploaded || builtIn ? 'Use a different answer sheet' : 'Load answer sheet', 'load-family-sheet', { variant: 'quiet' }) +
      '<input hidden type="file" accept=".txt,text/plain" data-family-sheet></div>';
  }

  function familyControls() {
    const question = state.content.family[state.current];
    if (state.familyEntries) {
      return '<section class="card control-card"><div class="card-heading"><div><h2>Scores revealed</h2><p>The answers are on TV.</p></div></div>' + nextButton() + '</section>';
    }
    const options = engine.familyPointOptions(question);
    return '<section class="card control-card"><div class="card-heading"><div><h2>Score the teams</h2><p>Collect every team’s answer before revealing scores.</p></div></div>' +
      familySource(question) +
      '<form id="family-form"><fieldset class="family-form" data-family-scoring' +
      (engine.familyRemaining(state) > 0 ? ' disabled' : '') + '>' + state.active.map(id =>
        '<div class="family-score-row"><label class="field"><span>' + safe(state.teams[id].name) + '</span><input name="answer-' + id +
        '" placeholder="Team answer" maxlength="160" autocomplete="off"></label><label class="field"><span>Points</span><select name="points-' + id +
        '" required><option value="">Set</option>' + options.map(points =>
          '<option value="' + points + '">' + points + (points === 0 ? ' · Pass / invalid' : points === 60 ? ' · Valid unlisted' : '') + '</option>'
        ).join('') + '</select></label></div>'
      ).join('') + '<button type="submit" class="button primary wide">Reveal the scores</button></fieldset></form></section>';
  }

  function fillFamilyScore(input) {
    const question = state.content.family[state.current];
    const key = engine.answerKey(input.value);
    const points = input.form.elements['points-' + input.name.slice('answer-'.length)];
    const uploaded = uploadedSheets.get(sheetKey(question));
    const match = uploaded?.get(key) ??
      question.answers?.find(([answer]) => engine.answerKey(answer) === key)?.[1] ??
      (uploaded ? undefined : builtInSheet(question)?.lookup.get(key));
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
    if (submitGauntlet(event)) return;
    if (event.target.id === 'reaping-form') {
      event.preventDefault();
      const values = new FormData(event.target);
      const pools = Object.fromEntries(['female','male'].map(pool => [pool, String(values.get(pool) ?? '').split(/\r?\n/u)]));
      try {
        change(game => engine.prepareReaping(game, pools));
      } catch (failure) {
        app.querySelector('#reaping-error').textContent = failure.message;
      }
      return;
    }
    if (event.target.id === 'estimate-form') {
      event.preventDefault();
      submitEstimate(event.target);
      return;
    }
    if (event.target.id !== 'family-form') return;
    event.preventDefault();
    unlockSound();
    const values = new FormData(event.target);
    const entries = state.active.map(id => ({
      answer: String(values.get('answer-' + id) ?? ''),
      points: values.get('points-' + id) === '' ? NaN : Number(values.get('points-' + id))
    }));
    if (change(game => {
      if (engine.scoreFamily(game, entries)) return true;
      app.querySelector('.family-feedback').textContent = 'Pick points for each team. Use 60 for a valid unlisted answer and zero for a pass or invalid answer. Matching answers need the same score.';
      return false;
    })) playCue('reveal');
  });

  function waitForAudio() {
    return Promise.race([audioResume, new Promise(resolve => setTimeout(resolve, 120))]);
  }

  async function drawTeam() {
    const draw = state.reaping;
    if (!draw?.plan || draw.shown === draw.plan.length || pendingDraw === draw) return;
    pendingDraw = draw;
    if (audioResume) await waitForAudio();
    if (state.reaping === draw && !muted && audioContext?.state === 'running') {
      render();
      playCue('reapingRoll');
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
    if (pendingDraw === draw) pendingDraw = null;
    if (state.reaping !== draw) return;
    stopOpeningCue();
    try {
      if (change(engine.revealTeam)) playCue('draw');
    } catch (failure) {
      message = failure.message;
      render();
    }
  }

  async function submitEstimate(form) {
    const estimate = state.estimate;
    if (!estimate || estimate.result || pendingEstimate === estimate) return;
    const values = new FormData(form);
    const guesses = estimate.teams.map(id => {
      const raw = String(values.get('guess-' + id) ?? '').trim();
      return raw ? Number(raw) : NaN;
    });
    const error = app.querySelector('#estimate-error');
    if (guesses.some(guess => !Number.isSafeInteger(guess) || guess < 0)) {
      error.textContent = 'Enter a whole number for every team.';
      return;
    }

    error.textContent = '';
    pendingEstimate = estimate;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Revealing…';
    unlockSound();
    if (audioResume) await waitForAudio();
    if (state.estimate === estimate && !muted && audioContext?.state === 'running') {
      playCue('fermiRoll');
      await new Promise(resolve => setTimeout(resolve, 650));
    }
    if (pendingEstimate === estimate) pendingEstimate = null;
    if (state.estimate === estimate) change(game => engine.revealEstimate(game, guesses));
  }

  function estimateControls() {
    const estimate = state.estimate;
    const pending = pendingEstimate === estimate;
    const next = estimate.result?.deciding.length > 1 ? 'Ask another question' :
      estimate.purpose === 'opening' ? 'Confirm order & introduce categories' : estimate.purpose === 'elimination' ? 'Show round standings' : 'Confirm result';
    return '<section class="card control-card"><div class="card-heading"><div><h2>Estimation round</h2><p>' +
      (estimate.result ? 'The benchmark and every guess are on TV.' : 'Collect one whole-number guess from each team.') +
      '</p></div></div>' + (estimate.result ? button(next, 'estimate-continue', { variant: 'primary wide' }) :
        '<form id="estimate-form"><div class="estimate-fields">' + estimate.teams.map(id =>
          '<label class="field"><span>' + safe(state.teams[id].name) + '</span><input name="guess-' + id +
          '" type="number" min="0" max="9007199254740991" step="1" required></label>'
        ).join('') + '</div><p id="estimate-error" class="family-feedback" role="alert"></p>' +
        '<button type="submit" class="button primary wide"' + (pending ? ' disabled>Revealing…' : '>Reveal benchmark &amp; guesses') + '</button></form>') +
      button('Cancel estimate', 'estimate-cancel', { variant: 'quiet wide' }) + '</section>';
  }

  function gauntletControls(game, view, preview = false) {
    const round = view.gauntlet;
    const { index, step, phase, ready, team } = round;
    const names = view.teams.map(item => safe(item.name));
    const config = game.content.gauntletChallenges;
    const next = (label, action, variant = 'primary wide') => button(label, 'gauntlet-' + action, { variant });
    let controls;
    if (phase === 'ready') {
      const start = ['Show photo · 12s', 'Show prompt · 30s', 'Start heat · 5s'][index];
      controls = index === 0 && !ready ? '<p>Upload a photo and write three questions and answers for Photo ' + (step + 1) + '.</p>' +
        next('Edit Flash Memory', 'setup') : next(start, 'start');
    } else if (phase === 'complete') {
      controls = preview ? next('Replay this game', 'replay') : !engine.gauntletComplete(game) ? next('Next game', 'next') :
        (engine.cutoffTeams(game).length > 1 ? button('Play Fermi tiebreaker', 'estimate-start', { variant: 'primary wide' }) :
          next('Start awards', 'finish'));
    } else if (phase === 'review') {
      controls = next('Continue', 'continue');
    } else if (index === 0 && phase === 'scoring') {
      controls = '<form id="gauntlet-score" class="gauntlet-form"><div class="answer-preview"><span class="eyebrow">Host answers</span><ol>' +
        config.memory[step].questions.map(([, answer]) => '<li>' + safe(answer) + '</li>').join('') + '</ol></div>' +
        names.map((name, i) => '<label class="field"><span>' + name + ' correct</span><select name="score-' + i + '">' +
          [0, 1, 2, 3].map(score => '<option>' + score + '</option>').join('') + '</select></label>').join('') +
        '<button class="button primary wide">Score &amp; reveal photo</button></form>';
    } else if (index === 1) {
      const expired = phase === 'expired';
      controls = '<div class="gauntlet-form">' +
        (expired ? '<p>Score any matches made before the buzzer.</p>' : '<p>Record each team’s attempts as they reveal their answers.</p>') +
        names.map((name, i) => {
          const finished = round.matched[i] || round.attempts[i] === engine.sameBrainAttempts;
          return '<div><strong>' + name + '</strong><p>' + sameBrainStatus(round, i) + '</p>' +
            (finished ? '' : '<div class="judging">' + button('Match', 'gauntlet-match', { id: i, variant: 'correct' }) +
              (expired ? '' : button('Miss', 'gauntlet-miss', { id: i, variant: 'incorrect' })) + '</div>') + '</div>';
        }).join('') + (expired ? next('Finish prompt', 'finish-prompt') : '') + '</div>';
    } else if (index === 2) {
      const other = view.teams.find(item => item.id !== team);
      controls = '<p>' + (phase === 'expired' ? 'Time is up. Make the call for the last answer.' : 'Pass the turn as soon as you hear a valid answer.') + '</p>' +
        next('Accept &amp; pass', 'pass-turn') + next('Award heat to ' + safe(other?.name), 'lose-turn', 'incorrect wide');
    } else {
      controls = '<p>' + (phase === 'viewing' ? 'The photo hides when the clock ends.' : 'Collect one set of written answers per team.') + '</p>';
    }
    return '<section class="card control-card gauntlet-controls"><div class="card-heading"><div><h2>Host controls</h2><p>' + engine.gauntletNames[index] + '</p></div></div>' + controls + '</section>';
  }

  function renderDevGauntlet() {
    const view = engine.audience(devGauntlet);
    devPreview = view;
    const preview = modal.querySelector('.dev-preview');
    preview.innerHTML = gauntletScreen(view.gauntlet, view.teams) + gauntletControls(devGauntlet, view, true);
    hydratePhotos(preview);
    const now = Date.now();
    tickGauntletClock(preview, now);
    onCountdown(now);
    broadcast();
  }

  function gauntletAction(action, input, now = Date.now(), preview = false) {
    if (action === 'setup') {
      if (state.clue || state.presented || (state.stage === 3 && state.gauntletPlay && !['ready', 'complete'].includes(state.gauntletPlay.phase))) return;
      if (preview) {
        devGauntlet = null;
        devPreview = null;
        broadcast();
      }
      setup('challenges', 0);
      return;
    }
    if (preview) {
      if (!devGauntlet) return;
      if (action === 'replay') devGauntlet.gauntletPlay = engine.newGauntlet(devGauntlet.gauntletPlay.index);
      else if (!engine.playGauntlet(devGauntlet, action, input, now)) return;
      renderDevGauntlet();
      const { index, step } = devGauntlet.gauntletPlay;
      if (action === 'start' && step === 0) playCue(gauntletCues[index]);
      playGauntletCue(action, devGauntlet.gauntletPlay);
      return;
    }
    if (action === 'finish') {
      const finalists = engine.cutoffTeams(state);
      if (finalists.length === 1) change(game => engine.requestAdvance(game, finalists[0]));
      return;
    }
    if (action === 'expire') {
      if (!engine.playGauntlet(state, action, input, now)) return;
      persist();
      render();
    } else if (!change(game => engine.playGauntlet(game, action, input, now))) return;
    if (!devPreview) playGauntletCue(action, state.gauntletPlay);
  }

  function playGauntletCue(action, round) {
    if (action === 'expire') playCue(round.phase === 'answering' ? 'write' : 'pens');
    if (round.index === 0 && action === 'score') playCue('reveal');
    if (action === 'pass-turn') playCue('pass');
    if (round.index === 1 && action === 'match') playCue('correct');
    if (round.index === 1 && action === 'miss') playCue('incorrect');
  }

  onGauntletTimeUp = now => {
    if (state.gauntletPlay?.deadline <= now) gauntletAction('expire', undefined, now);
    if (devGauntlet) {
      tickGauntletClock(modal, now);
      if (devGauntlet.gauntletPlay.deadline <= now) gauntletAction('expire', undefined, now, true);
    }
  };

  function submitGauntlet(event, preview = false) {
    if (event.target.id !== 'gauntlet-score') return false;
    event.preventDefault();
    unlockSound();
    const values = new FormData(event.target);
    gauntletAction('score', [0, 1].map(i => Number(values.get('score-' + i))), Date.now(), preview);
    return true;
  }

  function hostControls(view) {
    if (view.lineup) {
      const { steps, complete } = view.lineup;
      return '<section class="card control-card"><div class="card-heading"><h2>Lineup reveal</h2></div>' +
        (complete ? button('Start Fermi game', 'estimate-start', { variant: 'primary wide' }) :
          button(steps.length ? 'Reveal next step' : 'Reveal first step', 'lineup-next', { variant: 'primary wide' })) + '</section>';
    }
    if (view.prizeIntro) {
      const { complete, index } = view.prizeIntro;
      return '<section class="card control-card"><div class="card-heading"><h2>Prize introductions</h2></div>' +
        (complete ? button('Show tonight’s lineup', 'lineup-next', { variant: 'primary wide' }) :
          button(index === -1 ? 'Reveal first prize' : 'Reveal next prize', 'prize-intro-next', { variant: 'primary wide' })) + '</section>';
    }
    if (view.categoryIntro) {
      const { revealed, total } = view.categoryIntro;
      const label = !revealed.length ? 'Reveal first category' : revealed.length < total ? 'Reveal next category' : 'Open Jeopardy board';
      return '<section class="card control-card"><div class="card-heading"><h2>Category intro</h2></div>' +
        button(label, 'category-intro-next', { variant: 'primary wide' }) + '</section>';
    }
    if (state.stage === 4) {
      const next = (state.awardIndex ?? 0) + 1;
      if (next > view.placements.length) return '';
      const label = next < view.placements.length ? 'Reveal ' + awards[next].title.replace('!', '').toLowerCase() : 'Show final standings';
      return '<section class="card control-card"><div class="card-heading"><h2>Awards</h2></div>' +
        button(label, 'award-next', { variant: 'primary wide' }) + '</section>';
    }
    if (state.elimination) {
      const revealed = state.elimination.revealed;
      return '<section class="card control-card"><div class="card-heading"><div><h2>' +
        (revealed ? 'Results revealed' : 'Standings on TV') + '</h2><p>' +
        (revealed ? 'Continue when the teams are ready.' : 'Give everyone a moment to see where they finished.') + '</p></div></div>' +
        (revealed ? button('Continue to ' + engine.titles[state.stage + 1], 'cut-continue', { variant: 'primary wide' }) :
          button('Reveal who advances', 'cut-reveal', { variant: 'primary wide' })) + '</section>';
    }
    if (state.estimate) return estimateControls();
    if (view.gauntlet) return gauntletControls(state, view);
    if (state.reaping) return reapingControls();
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
    const skipFamily = stage === 2 && (state.current !== state.content.family.length - 1 || !state.familyEntries);
    const view = engine.audience(state);
    const title = view.welcome ? 'Welcome' : view.reaping ? 'The Reaping' : view.prizeIntro ? 'Prizes' : view.lineup ? 'Tonight’s Lineup' : view.elimination ? 'Elimination' : view.estimate ? 'Fermi game' : engine.titles[stage] ?? 'Games Night';
    app.innerHTML = '<header class="topbar"><div class="top-inner"><div class="brand"><span class="brand-mark">G</span><div><strong>Games Night</strong>' +
      '<small>Host console</small></div></div><div class="top-actions">' +
      button('Dev mode', 'dev-mode', { variant: 'top-quiet' }) +
      button(muted ? 'Unmute sound' : 'Mute sound', 'toggle-sound', { variant: 'top-quiet' }) +
      button(logos.edit + ' Setup & questions', 'setup', { variant: 'top-quiet' }) +
      button(logos.tv + ' Open TV display', 'open-tv', { variant: 'top-primary' }) +
      '</div></div></header><main class="host-layout"><nav class="progress" aria-label="Games night stages">' +
      shortNames.map((name, index) => '<span class="step ' + (stage === index ? 'current' : stage > index ? 'complete' : '') + '"' +
        (stage === index ? ' aria-current="step"' : '') + '><b>' + (stage > index ? '✓' : '0' + (index + 1)) +
        '</b><span>' + name + '</span></span>').join('') + '</nav>' +
      '<header class="hero stage-' + stage + '"><div class="hero-info"><span class="eyebrow">' +
      (view.welcome || view.reaping || view.prizeIntro || view.lineup ? 'Games Night' : stage === 4 ? 'Final standings' : stage === 0 ? 'Round 1 of 2' : stage === 1 ? 'Round 2 of 2' : state.active.length + (state.active.length === 1 ? ' team' : ' teams')) +
      '</span><h1>' + title + '</h1><p>' +
      (view.welcome ? 'Draw your teams before the opening estimate.' : view.reaping ? 'Reveal the teams before the prizes.' : view.prizeIntro ? 'Reveal the prizes on TV one at a time.' : view.lineup ? 'Walk the teams through the night’s schedule.' : view.elimination ? 'Reveal which teams advance.' : view.estimate ? 'Teams submit guesses before the benchmark is revealed.' :
      ['Scores carry into round two.', engine.hasElimination(state) ? 'The lowest-scoring team is eliminated after this round.' : 'Every team advances to Family Krillion.',
        'Each team answers. Rarer valid answers earn more points.', 'Three head-to-head games. Each win earns one point.', 'See who took the night.'][stage]) +
      '</p></div><div class="hero-art" aria-hidden="true"><span></span><i></i><b></b></div></header>' +
      '<div class="host-grid"><section class="card play-card">' + currentPanel(view) + '</section>' +
      '<div class="host-side">' + hostControls(view) + ((!view.welcome && (!view.reaping || view.reaping.drawn.length === view.reaping.total && view.reaping.total > 0)) ? rankings() : '') + '</div></div>' +
      '<footer class="host-footer"><div class="footer-status" role="status">' +
      safe(message || (storageAvailable ? 'Game saved in this browser' : 'Browser storage unavailable. Keep this window open.')) +
      '</div><div class="footer-actions">' +
      (stage < 2 && !view.welcome && !view.reaping && !view.prizeIntro && !view.lineup && !view.estimate && !view.elimination && !view.categoryIntro ? button('Phone a Friend', 'phone-modal', { variant: 'quiet' }) : '') +
      button(logos.undo + ' Undo', 'undo', { variant: 'quiet', disabled: !history.length }) +
      (stage === 4 ? button('New game', 'reset-modal', { variant: 'primary' }) : stage === 3 && state.gauntletPlay ? '' :
        button(skipFamily ? 'Skip Family Krillion' : actionLabels[stage], skipFamily ? 'skip-family' : 'advance-modal',
          { variant: 'footer-next', disabled: Boolean(state.clue || state.estimate || state.welcome || state.elimination || view.categoryIntro) })) +
      '</div></footer></main>' + (state.phone ? '<div class="phone-overlay">' + phoneCard(engine.audience(state).phone, true) + '</div>' : '');
    if (state.phone) app.querySelectorAll('.topbar, .host-layout').forEach(item => { item.inert = true; });
    hydratePhotos(app);
    tickClocks();
  }

  const draftPhotos = new Map();

  function setup(tab = 'teams', index = 0) {
    draftPhotos.clear();
    draft = engine.clone(state.content);
    draftNames = state.teams.map(team => team.name);
    draftPenalty = state.penalty;
    editTab = tab;
    editorIndex = index;
    drawSetup();
  }

  const field = (label, name, value, limit, multiline = false) =>
    '<label class="field"><span>' + safe(label) + '</span>' + (multiline ?
      '<textarea rows="2" data-field="' + name + '" maxlength="' + limit + '">' + safe(value) + '</textarea>' :
      '<input data-field="' + name + '" type="text" value="' + safe(value) + '" maxlength="' + limit + '">') + '</label>';
  const editablePair = row => editTab === 'gauntlet' ? draft.gauntlet[editorIndex] :
    draft.rounds[Number(editTab)][editorIndex].clues[row];
  const pairs = content => [...content.rounds.flatMap(round => round.flatMap(category => category.clues)), ...content.gauntlet];

  const photoIds = content => new Set([...pairs(content).flatMap(pair => pair.slice(2, 4)),
    ...content.gauntletChallenges.memory.map(item => item.photo)].filter(Boolean));

  function photoField(id, row, kind) {
    const label = kind === 'memory' ? 'group' : kind;
    return '<div class="editor-photo">' + photoMarkup(id, draftPhotos.get(id)) + (id ? '<small hidden></small>' : '') +
      '<label class="field"><span>' + (id ? 'Replace ' : 'Upload ') + label +
      ' photo</span><input type="file" data-photo-row="' + row + '" data-photo-kind="' + kind +
      '" accept="image/jpeg,image/png,image/webp"></label>' +
      (id ? button('Remove ' + label + ' photo', 'remove-' + kind + '-photo', { id: row, variant: 'quiet' }) : '') + '</div>';
  }

  const pairFields = ([question, answer, cluePhoto, answerPhoto], row, label) =>
    '<div class="editor-pair">' + field(label, 'question-' + row, question, 280, true) +
      field('Answer', 'answer-' + row, answer, 160) +
      '<div class="editor-photos">' + photoField(cluePhoto, row, 'clue') +
      photoField(answerPhoto, row, 'answer') + '</div></div>';

  async function encodePhoto(file) {
    const bitmap = await createImageBitmap(file);
    try {
      if (photoTypes.includes(file.type) && file.size <= maxPhotoBytes) {
        const original = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        if (validPhoto(original)) return original;
      }

      const canvas = document.createElement('canvas');
      let scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      for (let attempt = 0; attempt < 5; attempt++) {
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const quality of [.95, .9, .84]) {
          const source = canvas.toDataURL('image/jpeg', quality);
          if (validPhoto(source)) return source;
        }
        scale *= .8;
      }
      throw new Error('Photo could not be compressed.');
    } finally {
      bitmap.close();
    }
  }

  function gauntletEditor() {
    const { memory, sameBrain, lastWord } = draft.gauntletChallenges;
    const item = (name, contents) => '<section class="editor-pair"><h3>' + name + '</h3>' + contents + '</section>';
    switch (editorIndex) {
      case 0:
        return '<p>Upload three group photos and add three details to remember for each one.</p>' + memory.map(({ photo, questions }, index) =>
          item('Photo ' + (index + 1), photoField(photo, index, 'memory') + questions.map(([prompt, answer], row) =>
            field('Question ' + (row + 1), 'memory-question-' + index + '-' + row, prompt, 160) +
            field('Answer ' + (row + 1), 'memory-answer-' + index + '-' + row, answer, 160)).join(''))).join('');
      case 1:
        return sameBrain.map((prompt, index) => field(index === 3 ? 'Spare prompt for a draw' : 'Prompt ' + (index + 1),
          'match-prompt-' + index, prompt, 160)).join('');
      case 2:
        return lastWord.map((prompt, index) => field('Category ' + (index + 1), 'last-prompt-' + index, prompt, 160)).join('');
    }
  }

  function drawSetup() {
    const tabs = [['teams', 'Teams & rules'], ['0', 'Jeopardy I'], ['1', 'Jeopardy II'], ['family', 'Family Krillion'], ['challenges', 'Gauntlet'], ['gauntlet', 'Spare trivia']];
    let picker = '';
    let form;
    if (editTab === 'teams') {
      form = '<div class="editor-teams">' + draftNames.map((name, index) => field('Team ' + (index + 1), 'name-' + index, name, 32)).join('') + '</div>' +
        '<label class="check"><input type="checkbox" data-field="penalty"' + (draftPenalty ? ' checked' : '') +
        '> Deduct the clue value for incorrect Jeopardy answers</label>';
    } else if (editTab === 'challenges') {
      picker = '<label class="field pick"><span>Game</span><select data-field="editor-index">' + engine.gauntletNames.map((name, index) =>
        '<option value="' + index + '"' + (index === editorIndex ? ' selected' : '') + '>' + name + '</option>').join('') + '</select></label>';
      form = gauntletEditor();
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
          (item.archive ? '<label class="check"><input type="checkbox" data-field="builtin-bank"' +
            (item.useBuiltInBank !== false ? ' checked' : '') + '> Use built-in answer bank</label>' : '') +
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
    else if (editTab === 'challenges') {
      const config = draft.gauntletChallenges;
      const [kind, field, item] = key.split('-');
      if (kind === 'memory') config.memory[Number(item)].questions[row][field === 'question' ? 0 : 1] = target.value;
      else if (kind === 'match') config.sameBrain[row] = target.value;
      else if (kind === 'last') config.lastWord[row] = target.value;
    } else if (editTab === 'family') {
      const item = draft.family[editorIndex];
      if (key === 'prompt') item.prompt = target.value;
      else if (key === 'builtin-bank') {
        item.useBuiltInBank = target.checked;
        drawSetup();
        modal.querySelector('[data-field="builtin-bank"]').focus();
      }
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

  function advanceModal(skipFamily = false) {
    const stage = state.stage;
    if (skipFamily && stage !== 2) return;
    const ranks = engine.ranks(state);
    const eligible = stage === 3 ? ranks : [...ranks].reverse();
    const choosing = engine.hasElimination(state) || stage === 3;
    const tied = skipFamily ? [] : engine.cutoffTeams(state);
    const tie = tied.length > 1;
    const remaining = stage < 2 ? 25 - state.used.length : (stage === 2 ? state.content.family.length : state.content.gauntlet.length) -
      state.current - Number(stage === 2 ? Boolean(state.familyEntries) : state.presented);
    const warning = remaining > 0 ? '<p>' + remaining + ' ' + (stage < 2 ? 'clues' : remaining === 1 ? 'question' : 'questions') +
      (skipFamily ? ' will be skipped.</p>' : ' still to play.</p>') : '';
    const description = [
      'Scores carry into round two.',
      choosing ? 'Choose the team to eliminate. The other teams start Family Krillion on zero.' : 'Everyone advances to Family Krillion and starts on zero.',
      choosing ? 'Choose the team to eliminate. The other teams start the Gauntlet on zero.' : 'Everyone advances to the Gauntlet and starts on zero.',
      'Choose the Games Night champion.'
    ][stage];
    showModal(skipFamily ? 'Skip Family Krillion?' : actionLabels[stage],
      '<form id="' + (skipFamily ? 'skip-family-form' : 'advance-form') + '" class="modal-body"><p>' + description + '</p>' + warning +
      (choosing ? (tie ? '<p class="tie-note">Tied at the cutoff · ' + safe(tied.map(id => state.teams[id].name).join(', ')) +
        '</p>' + button('Play closest-to-the-number tiebreaker', 'estimate-start', { variant: 'primary' }) :
        '') +
        '<div class="radio-list">' + eligible.map((id, index) =>
          '<label ' + tone(id) + '><input type="radio" required name="team" value="' + id + '"' + (!skipFamily && !tie && index === 0 ? ' checked' : '') +
          '><span>' + safe(state.teams[id].name) + '</span><strong>' + number(state.scores[id]) + ' ' + pointsLabel(stage) + '</strong></label>'
        ).join('') + '</div>' : '') +
      '<div class="modal-footer">' + button('Keep playing', 'dismiss', { variant: 'quiet' }) +
      '<button class="button primary" type="submit">' + (skipFamily ? 'Go to the Gauntlet' : 'Confirm') + '</button></div></form>');
  }

  function resetModal() {
        showModal('Start a new game?', '<div class="modal-body"><p>Scores and progress will reset. Your player pools, rules and questions will carry over to a fresh draw.</p>' +
          '<div class="modal-footer">' + button('Cancel', 'dismiss', { variant: 'quiet' }) +
          button('Start a new game', 'reset', { variant: 'primary' }) + '</div></div>');
  }

  function phoneModal() {
    showModal('Phone a Friend', '<div class="modal-body"><p>Each team gets one call across the two Jeopardy rounds. Starting a call begins a 60-second countdown on the TV.</p><div class="radio-list">' +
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

  function validTeamNames(names) {
    const trimmed = names.map(name => name.trim());
    if (trimmed.some(name => !name || name.length > 32) ||
        new Set(trimmed.map(name => name.toLocaleLowerCase())).size !== state.teams.length) {
      throw new Error('Enter distinct team names, up to 32 characters each.');
    }
    return trimmed;
  }

  function renameModal() {
    showModal('Rename teams', '<form id="rename-form" class="modal-body"><div class="score-editor">' +
      state.teams.map((team, index) => '<label class="field"><span>Team ' + (index + 1) +
        '</span><input name="name-' + index + '" type="text" maxlength="32" value="' + safe(team.name) + '" required></label>').join('') +
      '</div><p class="modal-error" role="alert"></p><div class="modal-footer">' +
      button('Cancel', 'dismiss', { variant: 'quiet' }) +
      '<button type="submit" class="button primary">Save names</button></div></form>');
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
    unlockSound();
    if (target.dataset.action.startsWith('gauntlet-')) {
      gauntletAction(target.dataset.action.slice(9), Number(target.dataset.id));
      return;
    }
    const id = Number(target.dataset.id);
    switch (target.dataset.action) {
      case 'toggle-sound':
        muted = !muted;
        write(soundKey, muted);
        target.textContent = muted ? 'Unmute sound' : 'Mute sound';
        if (cueVolume) cueVolume.gain.value = muted ? 0 : 1;
        if (muted) {
          stopOpeningCue();
          stopPhoneMusic();
          stopAwardCue();
        }
        else unlockSound();
        break;
      case 'cut-reveal': change(engine.revealElimination); break;
      case 'cut-continue': change(engine.continueElimination); break;
      case 'category-intro-next': change(engine.continueCategoryIntro); break;
      case 'phone-modal': phoneModal(); break;
      case 'phone-pickup':
        if (state.phone?.ends > Date.now() && change(engine.endCall)) playCue('phonePickup');
        break;
      case 'phone-end': change(engine.endCall); break;
      case 'reap-start': change(engine.startReaping); break;
      case 'reap-team': drawTeam(); break;
      case 'prize-intro-next': change(engine.revealOpeningPrize); break;
      case 'lineup-next': change(engine.revealLineupStep); break;
      case 'estimate-start': change(game => engine.startEstimate(game, window.estimationQuestions)); break;
      case 'estimate-continue': change(game => engine.continueEstimate(game, window.estimationQuestions)); break;
      case 'estimate-cancel': change(game => { game.estimate = null; }); break;
      case 'family-stop':
        if (change(engine.endFamilyTimer)) {
          liveFamilyDeadline = null;
          playCue('pens');
        }
        break;
      case 'wager-modal': wagerModal(); break;
      case 'dev-mode': devModal(); break;
      case 'welcome-jingle': playWelcomeCue(true); break;
      case 'open-tv': openTv(); playWelcomeCue(); render(); break;
      case 'setup':
        if (state.clue || state.presented || (state.stage === 3 && state.gauntletPlay && !['ready', 'complete'].includes(state.gauntletPlay.phase))) {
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
      case 'correct':
      case 'incorrect': {
        const correct = target.dataset.action === 'correct';
        if (change(game => engine.judge(game, correct))) playCue(correct ? 'correct' : 'incorrect');
        break;
      }
      case 'reveal-answer':
        if (change(game => {
          if (game.showAnswer) return false;
          game.showAnswer = true;
        })) playCue('reveal');
        break;
      case 'present': change(engine.presentPrompt); break;
      case 'next': change(engine.nextPrompt); break;
      case 'load-family-sheet': app.querySelector('[data-family-sheet]').click(); break;
      case 'undo': undo(); break;
      case 'award-next': {
        if (state.stage !== 4 || (state.awardIndex ?? 0) >= engine.audience(state).placements.length) break;
        stopAwardCue();
        state.awardIndex = (state.awardIndex ?? 0) + 1;
        persist();
        render();
        playAwardCue();
        break;
      }
      case 'skip-family': advanceModal(true); break;
      case 'advance-modal': advanceModal(); break;
      case 'rename-modal': renameModal(); break;
      case 'score-modal': scoreModal(); break;
      case 'reset-modal':
        resetModal();
        break;
    }
  });

  modal.addEventListener('input', event => {
    if (draft && event.target.dataset.field && event.target.dataset.field !== 'dev-question') editField(event.target);
  });

  modal.addEventListener('change', async event => {
    if (event.target.dataset.field === 'dev-question') {
      showDevQuestion(event.target.value);
      return;
    }
    if (event.target.hasAttribute('data-photo-row')) {
      const file = event.target.files[0];
      if (!file) return;
      const row = Number(event.target.dataset.photoRow);
      const memory = event.target.dataset.photoKind === 'memory';
      const pair = memory ? draft.gauntletChallenges.memory[row] : editablePair(row);
      const activeDraft = draft;
      const slot = memory ? 'photo' : event.target.dataset.photoKind === 'answer' ? 3 : 2;
      try {
        const source = await encodePhoto(file);
        if (!modal.open || activeDraft !== draft || (!memory && !pairs(draft).includes(pair))) return;
        const id = crypto.randomUUID();
        draftPhotos.set(id, source);
        pair[slot] = id;
        drawSetup();
      } catch {
        error('Could not load that photo. Try a JPG, PNG or WebP file.');
      }
      return;
    }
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
      draftPhotos.clear();
      for (const id of photoIds(draft)) {
        const source = data.photos?.[id];
        if (id && validPhoto(source)) draftPhotos.set(id, source);
      }
      editorIndex = 0;
      drawSetup();
    } catch (failure) {
      error(failure.message);
      event.target.value = '';
    }
  });

  modal.addEventListener('submit', event => {
    if (submitGauntlet(event, true)) return;
    event.preventDefault();
    unlockSound();
    const values = new FormData(event.target);
    if (event.target.id === 'rename-form') {
      try {
        const names = validTeamNames(state.teams.map((team,index) => String(values.get('name-' + index) ?? '')));
        const familyForm = app.querySelector('#family-form, #estimate-form');
        const pending = familyForm ? new FormData(familyForm) : null;
        modal.close();
        change(game => { game.teams.forEach((team,index) => { team.name = names[index]; }); });
        const updated = app.querySelector('#family-form, #estimate-form');
        if (pending && updated) {
          for (const [key,value] of pending) {
            if (updated.elements[key]) updated.elements[key].value = value;
          }
        }
      } catch (failure) {
        error(failure.message);
      }
      return;
    }
    modal.close();
    if (['advance-form', 'skip-family-form'].includes(event.target.id)) {
      const team = values.get('team');
      const advance = event.target.id === 'skip-family-form' ? engine.skipFamily : engine.requestAdvance;
      change(game => advance(game, team === null ? null : Number(team)));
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

  modal.addEventListener('click', async event => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    unlockSound();
    if (target.dataset.action.startsWith('gauntlet-')) {
      gauntletAction(target.dataset.action.slice(9), Number(target.dataset.id), Date.now(), true);
      return;
    }
    switch (target.dataset.action) {
      case 'dismiss': modal.close(); break;
      case 'dev-open-tv': openTv(); break;
      case 'dev-reveal': {
        const reveal = target.dataset.id === 'show';
        showDevQuestion(devSelection, reveal);
        if (reveal) playCue('reveal');
        break;
      }
      case 'estimate-start':
        modal.close();
        change(game => engine.startEstimate(game, window.estimationQuestions));
        break;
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
      case 'remove-clue-photo':
      case 'remove-answer-photo':
        editablePair(Number(target.dataset.id))[target.dataset.action === 'remove-answer-photo' ? 3 : 2] = null;
        drawSetup();
        break;
      case 'remove-memory-photo':
        draft.gauntletChallenges.memory[Number(target.dataset.id)].photo = null;
        drawSetup();
        break;
      case 'import': modal.querySelector('[data-field="import-file"]').click(); break;
      case 'template':
      case 'export': {
        try {
          const data = engine.normalizeContent(target.dataset.action === 'template' ? window.sampleGames : draft);
          const photos = {};
          for (const id of photoIds(data)) {
            const source = draftPhotos.get(id) ?? await loadPhoto(id);
            if (validPhoto(source)) photos[id] = source;
          }
          if (Object.keys(photos).length) data.photos = photos;
          const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = 'games-night-questions.json';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
          error('Could not read saved photos for the export.');
        }
        break;
      }
      case 'save-setup': {
        target.disabled = true;
        const activeDraft = draft;
        try {
          const content = engine.normalizeContent(draft);
          const names = validTeamNames(draftNames);
          const penalty = draftPenalty;
          const photos = [...photoIds(content)].filter(id => draftPhotos.has(id)).map(id => [id, draftPhotos.get(id)]);
          if (photos.length) {
            await savePhotos(photos).catch(() => { throw new Error('Could not save photos to browser storage.'); });
          }
          if (!modal.open || draft !== activeDraft) return;
          modal.close();
          change(game => {
            game.content = content;
            game.penalty = penalty;
            game.teams.forEach((team, id) => { team.name = names[id]; });
            if (game.stage === 3) game.current = Math.min(game.current, content.gauntlet.length - 1);
          });
        } catch (failure) {
          error(failure.message);
        } finally {
          target.disabled = false;
        }
        break;
      }
      case 'reset-modal': resetModal(); break;
      case 'reset':
        modal.close();
        stopOpeningCue();
        stopAwardCue();
        welcomePlayed = false;
        change(game => Object.assign(game, upgradeState(engine.newGame(game.content, game.teams.map(team => team.name), game.penalty)), { roster: game.roster ?? null }));
        break;
    }
  });

  persist();
  render();
})();
