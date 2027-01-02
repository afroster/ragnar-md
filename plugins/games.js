const { Module, lang } = require('../lib');
const text = lang.plugins.games;
const axios = require('axios');
const game = new Map();

const { startGame } = require('./games/flaggame');
const { Quiz } = require('anime-quiz');
const sharp = require('sharp');
const { Chess } = require('chess.js');
const TicTacToe = require('../lib/tictactoe-d');


Module({
    command: 'guessflag',
    aliases: ['gsflag'],
    package: 'games',
    description: text.flag_desc
})(async (message) => {
    await startGame(message, message.from);
});


Module({
  command: 'animequiz',
  package: 'games',
  description: text.anime_desc,
})(async (message, match) => {
  if (!message.isGroup) return;
  if (game.has(message.from)) return await message.reply(text.quiz_running);
  const count = Math.min(parseInt(match) || 6, 20);
  const quiz = new Quiz();
  const get = quiz.getRandom();
  const session = {
    starter: message.sender,
    score: 0,
    lives: 3,
    total: 1,
    max: count,
    quiz,
    current: get
  };
  game.set(message.from, session);
  const options = get.options.map((opt, i) => `${i + 1}. ${opt}`).join('\n');
  const content = text.quiz_message(
    '',
    `${text.quiz_header}\n\n${text.question}\n${get.question}`,
    `${text.options}\n${options}`,
    text.lives(session.lives),
    text.score(session.score),
    session.total,
    session.max
  );
  await message.send(content);
});

Module({
  on: 'text',
})(async (message) => {
  const session = game.get(message.from);
  if (!session || message.sender !== session.starter) return;
  const body = message.body.trim();
  if (!/^[1-4]$/.test(body)) return;
  const index = parseInt(body) - 1;
  const options = session.current.options;
  const correct = session.current.answer;
  const selected = options[index];
  if (!selected) return;
  let feedback;
  if (selected === correct) {
    session.score++;
    feedback = text.correct;
  } else {
    session.lives--;
    feedback = text.wrong(correct); }
  if (session.lives === 0 || session.total >= session.max) {
    game.delete(message.from);
    return await message.send(
      text.game_over(`${session.score} / ${session.total}`)
    );
  }

  const next = session.quiz.getRandom();
  session.current = next;
  session.total++;
  const op = next.options.map((opt, i) => `${i + 1}. ${opt}`).join('\n');
  const q = text.quiz_message(
    feedback,
    `${text.question}\n${next.question}`,
    `${text.options}\n${op}`,
    text.lives(session.lives),
    text.score(session.score),
    session.total,
    session.max
  );
  await message.send(q);
});

const rooms = new Map();
const pieces = {
    wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
    bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};

function getName(jid) {
    return jid.split('@')[0];
}

function getMove(input) {
    return input.replace(/[\s-]/g, '').toLowerCase();
}

function getPlayer(room, jid) {
    if (room.players.white === jid) return text.white;
    if (room.players.black === jid) return text.black;
    return null;
}

const api = 'https://www.mzazi.shop/api/games/chess-puzzle';
const x_key = 'YOUR_API_KEY';
async function getPuzzle() {
    const { data } = await axios.get(api, {
        params: { apikey: x_key },
        timeout: 30000
    });
    if (data?.status === false || !data?.result?.id) {
        throw new Error('Could not get a puzzle');
    }

    const id = data.result.id;
    const { data: lichess } = await axios.get(
        `https://lichess.org/api/puzzle/${id}`,
        {
            headers: {
                'User-Agent': 'WhatsAppChessBot/1.0',
                Accept: 'application/json'
            },
            timeout: 30000
        }
    );
    if (!lichess?.game?.pgn || !Number.isInteger(lichess?.puzzle?.initialPly)) {
        throw new Error('Could not retrieve the puzzle position');
    }
    const board = new Chess();
    board.loadPgn(lichess.game.pgn);
    if (board.history().length < lichess.puzzle.initialPly) {
        throw new Error('Invalid puzzle position');
    }

    while (board.history().length > lichess.puzzle.initialPly) {
        board.undo();
    }

    return {
        id,
        board,
        rating: lichess.puzzle.rating,
        plays: lichess.puzzle.plays
    };
}

async function makeBoard(room) {
    const board = room.board.board();
    const last = room.lastMove;
    const size = 800;
    const cell = 100;
    let svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" fill="#202b24"/>
    `;
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const square = String.fromCharCode(97 + col) + (8 - row);
            const item = board[row][col];
            const light = (row + col) % 2 === 0;
            let color = light ? '#eeeed2' : '#769656';
            if (last && (last.from === square || last.to === square)) {
                color = '#baca44';
            }
            const x = col * cell;
            const y = row * cell;
            svg += `
            <rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${color}"/>
            `;
            if (item) {
                const symbol = pieces[item.color + item.type];
                const fill = item.color === 'w' ? '#ffffff' : '#171d18';
                const stroke = item.color === 'w' ? '#333333' : '#ffffff';
                svg += `
                <text x="${x + 50}" y="${y + 72}"
                    text-anchor="middle"
                    font-size="76"
                    font-family="DejaVu Sans, Arial, sans-serif"
                    fill="${fill}"
                    stroke="${stroke}"
                    stroke-width="1"
                    paint-order="stroke">${symbol}</text>
                `;
            }

            if (col === 0) {
                svg += `
                <text x="${x + 5}" y="${y + 17}"
                    font-size="14"
                    font-weight="bold"
                    fill="${light ? '#769656' : '#eeeed2'}">${8 - row}</text>
                `;
            }

            if (row === 7) {
                svg += `
                <text x="${x + 88}" y="${y + 94}"
                    font-size="14"
                    font-weight="bold"
                    fill="${light ? '#769656' : '#eeeed2'}">${String.fromCharCode(97 + col)}</text>
                `;
            }
        }
    }

    svg += '</svg>';
    return sharp(Buffer.from(svg)).png().toBuffer();
}

async function sendBoard(message, room, caption) {
    const image = await makeBoard(room);
    return message.send({
        image,
        caption
    });
}

function getCaption(room, extra = '') {
    const turn = room.board.turn() === 'w' ? text.white : text.black;
    return text.chess_caption(
        getName(room.players.white),
        getName(room.players.black),
        room.rating,
        room.id,
        extra,
        turn
    );
}

async function startRoom(message, room) {
    try {
        const puzzle = await getPuzzle();
        room.board = puzzle.board;
        room.rating = puzzle.rating;
        room.plays = puzzle.plays;
        room.id = puzzle.id;
        room.status = 'playing';
        room.lastMove = null;
        const first = room.board.turn() === 'w' ? text.white : text.black;
        return sendBoard(
            message,
            room,
            getCaption(room, text.game_started(first))
        );

    } catch (error) {
        console.error(error.response?.data || error.message);
        rooms.delete(room.group);
        return message.send(text.could_not_start);
    }
}

    Module({
  command: 'chess',
  package: 'games',
  description: text.chess_desc,
})(async (message, match) => {      
    try {
        if (!message.isGroup) return;
        const group = message.from;
        const sender = message.user;
        if (!group?.endsWith('@g.us')) {
            return message.send(text.group_only);
        }
        if (!sender || sender === group) {
            return message.send(text.identify_player);
        }

        const input = String(
            match || message.body?.split(/\s+/).slice(1).join(' ') || ''
        ).trim().toLowerCase();
        let room = rooms.get(group);
        if (input === 'join') {
            if (!room) {
                return message.send(text.no_chess_room);
            }

            if (room.status !== 'waiting') {
                return message.send(text.already_started);
            }

            if (room.players.white === sender) {
                return message.send(text.created_room);
            }

            if (room.players.black) {
                return message.send(text.room_full);
            }

            room.players.black = sender;
            return startRoom(message, room);
        }

        if (input === 'board') {
            if (!room || room.status !== 'playing') {
                return message.send(text.no_active_game);
            }
            if (!getPlayer(room, sender)) {
                return message.send(text.not_player);
            }

            return sendBoard(message, room, getCaption(room));
        }

        if (input === 'quit' || input === 'exit') {
            if (!room) {
                return message.send(text.no_active_room);
            }

            if (room.players.white !== sender && room.players.black !== sender) {
                return message.send(text.not_player);
            }

            rooms.delete(group);
            return message.send(text.ended);
        }

        if (input === 'start') {
            if (!room || room.status !== 'waiting') {
                return message.send(text.no_waiting_room);
            }
            if (room.players.white !== sender) {
                return message.send(text.creator_only);
            }
            if (!room.players.black) {
                return message.send(text.waiting_player);
            }
            return startRoom(message, room);
        }
        if (room) {
            return message.send(text.existing_room);
        }

        room = {
            group,
            host: sender,
            players: {
                white: sender,
                black: null
            },
            status: 'waiting'
        };

        rooms.set(group, room);

        return message.send(
            text.chess_created(getName(sender))
        );

    } catch (error) {
        console.error(error.response?.data || error.message);

        return message.send(text.could_not_process);
    }
});

Module({
    on: 'text'
})(async({ message }) => {
    try {
        const group = message.from;
        const sender = message.sender;
        if (!group?.endsWith('@g.us') || !sender) return;
        const room = rooms.get(group);
        if (!room || room.status !== 'playing') return;
        const input = String(message.body || '').trim().toLowerCase();
        if (!input || input.startsWith('.')) return;
        const move = getMove(input);
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return;
        const player = getPlayer(room, sender);
        if (!player) return;
        const turn = room.board.turn() === 'w' ? text.white : text.black;
        if (player !== turn) {
            return message.send(text.turn(turn));
        }

        let result;
        try {
            result = room.board.move({
                from: move.slice(0, 2),
                to: move.slice(2, 4),
                promotion: move[4] || 'q'
            });
        } catch (error) {
            return message.send(text.illegal_move);
        }

        if (!result) {
            return message.send(text.illegal_move);
        }

        room.lastMove = {
            from: result.from,
            to: result.to
        };

        if (room.board.isGameOver()) {
            let outcome = text.game_over_plain;

            if (room.board.isCheckmate()) {
                const winner = room.board.turn() === 'w' ? text.black : text.white;
                outcome = text.checkmate(winner);

            } else if (room.board.isStalemate()) {
                outcome = text.stalemate;

            } else if (room.board.isThreefoldRepetition()) {
                outcome = text.repetition_draw;

            } else if (room.board.isInsufficientMaterial()) {
                outcome = text.material_draw;

            } else if (room.board.isDraw()) {
                outcome = text.draw;
            }

            const caption = getCaption(room, outcome);

            rooms.delete(group);

            return sendBoard(message, room, caption);
        }

        const next = room.board.turn() === 'w' ? text.white : text.black;

        return sendBoard(
            message,
            room,
            getCaption(room, text.move(player, result.san, next))
        );

    } catch (error) {
        console.error( error.response?.data || error.message);
    }
});

const connect4Games = new Map();

Module({
  command: 'connect4',
  package: 'games',
  description: text.connect4_desc
})(async (message, match) => {
  if (!message.isGroup) return;
  const mention = message.raw.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
  if (!mention) return await message.send(text.mention_challenge);
  if (connect4Games.has(message.from)) return await message.send(text.in_progress);
  const board = Array.from({ length: 7 }, () => Array(6).fill(''));
  const info = {
    board,
    player1: message.sender,
    player2: mention,
    current: null,
    started: false,
    timeoutId: null 
  };

  info.timeoutId = setTimeout(() => {
    if (connect4Games.has(message.from) && !info.started) {
      connect4Games.delete(message.from);
      message.send(text.canceled);
    }
  }, 60 * 1000);

  connect4Games.set(message.from, info);
  await message.send(`${text.connect_four}\n\n${text.accept_challenge(mention.split('@')[0])}`, { mentions: [mention] });
});

Module({
  on: 'text'
})(async (message) => {
  const session = connect4Games.get(message.from);
  if (!session) return;
  const { player1, player2, board, started, timeoutId } = session;
  const sender = message.sender;
  const body = message.body.trim().toLowerCase();
  const ctx = (board) => {
    const sta = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣'];
    let str = `${text.board_header}\n\n`;
    for (let r = 0; r < 7; r++) {
      str += sta[r] + ' ';
      for (let c = 0; c < 6; c++) {
        str += board[r][c] || '⚪';
      }
      str += '\n';
    }
    return str;
  };

  const checkWin = (board, token) => {
    const ROWS = 7, COLS = 6;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        if (
          board[r][c] === token &&
          board[r][c+1] === token &&
          board[r][c+2] === token &&
          board[r][c+3] === token
        ) return true;
      }
    }
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 4; r++) {
        if (
          board[r][c] === token &&
          board[r+1][c] === token &&
          board[r+2][c] === token &&
          board[r+3][c] === token
        ) return true;
      }
    }
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        if (
          board[r][c] === token &&
          board[r+1][c+1] === token &&
          board[r+2][c+2] === token &&
          board[r+3][c+3] === token
        ) return true;
      }
    }
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 3; c < COLS; c++) {
        if (
          board[r][c] === token &&
          board[r+1][c-1] === token &&
          board[r+2][c-2] === token &&
          board[r+3][c-3] === token
        ) return true;
      }
    }
    return false;
  };

  if (!started) {
    if (sender === player2 && body === 'join') {
      clearTimeout(timeoutId); 
      session.started = true;
      session.current = player1;
      const view = ctx(board) +
        text.player_starts(player1.split('@')[0], player2.split('@')[0]);
      return await message.send(view, { mentions: [player1, player2] });
    }
    return;
  }

  if (body === 'surrender') {
    if (sender !== player1 && sender !== player2) return;
    const opponent = sender === player1 ? player2 : player1;
    connect4Games.delete(message.from);
    return await message.send(text.surrendered(sender.split('@')[0], opponent.split('@')[0]), { mentions: [sender, opponent] });
  }

  if (sender !== session.current) return;
  if (!/^[1-7]$/.test(body)) return await message.reply(text.column_prompt);
  const col = parseInt(body) - 1;
  for (let row = 6; row >= 0; row--) {
    if (!board[row][col]) {
      board[row][col] = sender === player1 ? '🔴' : '🟡';
      if (checkWin(board, board[row][col])) {
        const result = ctx(board) +
          text.wins(player1.split('@')[0], player2.split('@')[0], sender.split('@')[0]);
        connect4Games.delete(message.from);
        return await message.send(result, { mentions: [player1, player2] });
      }

      if (board.every(r => r.every(cell => cell))) {
        const draw = ctx(board) +
          text.draw_result(player1.split('@')[0], player2.split('@')[0]);
        connect4Games.delete(message.from);
        return await message.send(draw, { mentions: [player1, player2] });
      }

      session.current = sender === player1 ? player2 : player1;
      const turn = ctx(board) +
        text.player_turn(player1.split('@')[0], player2.split('@')[0], session.current.split('@')[0]);
      return await message.send(turn, { mentions: [player1, player2] });
    }
  }

  return await message.send(text.column_full);
});

const games = new Map();

function srt_r(boardStr) {
  return boardStr.split('\n').map(r => {
    return r.split(' | ').map(v => {
      if (v === '❌' || v === '⭕') return v;
      return ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'][parseInt(v)-1];
    }).join('');
  }).join('\n');
}

Module({
  command: 'ttt',
  package: 'games',
  description: text.ttt_desc,
})(async (message, match) => {
  if (!message.isGroup) return;
  const input = match?.trim() || '';
  const is_ai = input === '--auto';
  if (games.has(message.from)) return await message.send(text.game_running);
  const mention = message.raw.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
  const reply = message.quoted?.sender;
  const opponent = mention || reply || (is_ai ? 'auto' : null);
  if (!opponent) return await message.send(text.ttt_opponent);
  const game = new TicTacToe(message.sender, opponent === 'auto' ? 'bot' : opponent);
  const session = {
    starter: message.sender,
    opponent,
    game,
    state: 'PLAYING',
    isAuto: opponent === 'auto',
    chatId: message.from,
    id: 'ttt-' + Date.now()
  };
  
  games.set(message.from, session);  
  const dis = text.ttt_initial(
    session.game.activePlayer.split('@')[0],
    srt_r(session.game.displayBoard()),
    session.id,
    session.game.p1.split('@')[0],
    session.is_ai ? text.bot_player : session.game.p2.split('@')[0]
  );

  if (session.is_ai) {
  await message.send(dis);
  } else {
  await message.send({text: dis, mentions: [session.game.p1, session.game.p2]
  });
  }
});

Module({
  on: 'text',
})(async (message) => {
  const session = games.get(message.from);
  if (!session) return;
  const body = message.body.trim();
  const s_id = message.sender;
  if (/^(surrender|give up)$/i.test(body)) {
  if (session.is_ai && s_id === session.game.p1) {
      await message.send(text.surrender_bot(s_id.split('@')[0], session.id));
      games.delete(message.from);
      return;
    } else if (!session.is_ai && [session.game.p1, session.game.p2].includes(s_id)) {
      const winner = s_id === session.game.p1 ? session.game.p2 : session.game.p1;
      await message.send(text.surrender_player(s_id.split('@')[0], winner.split('@')[0], session.id));
      games.delete(message.from);
      return;
    }
  }
  if (session.is_ai) {
    if (s_id !== session.game.p1) return;
  } else {
    if (![session.game.p1, session.game.p2].includes(s_id)) return;
    if (s_id !== session.game.activePlayer) return;
  }
  if (!/^[1-9]$/.test(body)) return;
  const pos = parseInt(body) - 1;
  const ok = session.game.play(pos);
  if (!ok) return message.send(text.position_taken);
  const mover = () => {
    if (session.game.victor || session.game.totalMoves === 9) return;
    const ap = [];
    for (let i = 0; i < 9; i++) {
      if (!((session.game._p1Board | session.game._p2Board) & (1 << i))) {
        ap.push(i);
      }
    }
    if (ap.length > 0) {
      const ra = ap[Math.floor(Math.random() * ap.length)];
      session.game.play(ra);
    }
  };
  if (session.is_ai && session.game.activePlayer === 'bot' && !session.game.victor && session.game.totalMoves < 9) {
    mover();
  }
  const winner = session.game.victor;
  const tie = session.game.totalMoves === 9;
  let status;
  if (winner) {
    if (session.is_ai) {
    status = winner === session.game.p1 ? text.ai_wins(winner.split('@')[0]) : text.bot_wins;
    } else {
    status = text.ai_wins(winner.split('@')[0]);
    }
  } else if (tie) {
    status = text.tie;
  } else {
    if (session.is_ai) {
    status = session.game.activePlayer === session.game.p1 ? text.ai_turn(session.game.activePlayer.split('@')[0]) : text.bot_turn;
    } else {
    status = text.ai_turn(session.game.activePlayer.split('@')[0]);
    }
  }

  const dis = text.ttt_state(
    status,
    srt_r(session.game.displayBoard()),
    session.id,
    session.game.p1.split('@')[0],
    session.is_ai ? text.bot_player : session.game.p2.split('@')[0],
    !winner && !tie ? text.ttt_move_help : ''
  );

  await message.send(dis);
  if (winner || tie) games.delete(message.from);
});
