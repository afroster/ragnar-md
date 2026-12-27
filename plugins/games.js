const { Module } = require('../lib');
const axios = require('axios');
const game = new Map();

const { startGame } = require('./games/flaggame');
const { Quiz } = require('anime-quiz');
const sharp = require('sharp');
const { Chess } = require('chess.js');
const TicTacToe = require('../lib/tictactoe-d');

// ===== Games.js =====
Module({
    command: 'guessflag',
    aliases: ['gsflag'],
    package: 'games',
    description: 'Play the guess the flag game'
})(async (message) => {
    await startGame(message, message.from);
});

// ===== anime-quiz.js =====
const game = new Map();

Module({
  command: 'animequiz',
  package: 'games',
  description: 'Anime quiz game for groups only',
})(async (message, match) => {
  if (!message.isGroup) return;
  if (game.has(message.from)) return await message.reply('_A quiz is already running_');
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
  const content = `🎌 *Anime Quiz Game*\n\n🧠 *Question:*\n${get.question}\n\n🎯 *Options:*\n${options}\n\n❤️ *Lives:* ${session.lives}\n🏅 *Score:* ${session.score}\n📋 *Question:* ${session.total}/${session.max}\n\n*💬 Reply with the correct num (1-4)*`;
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
    feedback = '✅ *Correct*';
  } else {
    session.lives--;
    feedback = `❌ *Wrong*\n✅ *Answer:* ${correct}`; }
  if (session.lives === 0 || session.total >= session.max) {
    game.delete(message.from);
    return await message.send(
      `🛑 *Game Over*\n\n🏅 *Final Score:* ${session.score} / ${session.total}`
    );
  }

  const next = session.quiz.getRandom();
  session.current = next;
  session.total++;
  const op = next.options.map((opt, i) => `${i + 1}. ${opt}`).join('\n');
  const q = `${feedback}\n\n🧠 *Question:*\n${next.question}\n\n🎯 *Options:*\n${op}\n\n❤️ *Lives:* ${session.lives}\n🏅 *Score:* ${session.score}\n📋 *Question:* ${session.total}/${session.max}\n\n*💬 Reply with the correct num (1-4)*`;
  await message.send(q);
});

// ===== chess.js =====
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
    if (room.players.white === jid) return 'White';
    if (room.players.black === jid) return 'Black';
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
    const turn = room.board.turn() === 'w' ? 'White' : 'Black';

    return `♟️ *CHESS*

*Player 1:* ${getName(room.players.white)}
*Player 2:* ${getName(room.players.black)}

*White:* ${getName(room.players.white)}
*Black:* ${getName(room.players.black)}

*Rating:* ${room.rating}
*Puzzle:* ${room.id}

${extra}

*Turn:* ${turn}
Send your move directly
Example: e2e4

.chess board - Show board
.chess quit - End game`;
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
        const first = room.board.turn() === 'w' ? 'White' : 'Black';
        return sendBoard(
            message,
            room,
            getCaption(room, `Game started!\n${first} plays first.`)
        );

    } catch (error) {
        console.error(error.response?.data || error.message);
        rooms.delete(room.group);
        return message.send('Could not start the chess game. Try again');
    }
}

    Module({
  command: 'chess',
  package: 'games',
  description: 'Play multiplayer chess',
})(async (message, match) => {      
    try {
        if (!message.isGroup) return;
        const group = message.from;
        const sender = message.user;
        if (!group?.endsWith('@g.us')) {
            return message.send('Chess is only available in group chats');
        }
        if (!sender || sender === group) {
            return message.send('Could not identify the player');
        }

        const input = String(
            match || message.body?.split(/\s+/).slice(1).join(' ') || ''
        ).trim().toLowerCase();
        let room = rooms.get(group);
        if (input === 'join') {
            if (!room) {
                return message.send('There is no chess room. Type .chess to create one');
            }

            if (room.status !== 'waiting') {
                return message.send('This chess game has already started');
            }

            if (room.players.white === sender) {
                return message.send('You already created this room');
            }

            if (room.players.black) {
                return message.send('This chess room is already full');
            }

            room.players.black = sender;
            return startRoom(message, room);
        }

        if (input === 'board') {
            if (!room || room.status !== 'playing') {
                return message.send('There is no active chess game');
            }
            if (!getPlayer(room, sender)) {
                return message.send('You are not part of this chess game');
            }

            return sendBoard(message, room, getCaption(room));
        }

        if (input === 'quit' || input === 'exit') {
            if (!room) {
                return message.send('There is no active chess room');
            }

            if (room.players.white !== sender && room.players.black !== sender) {
                return message.send('You are not part of this chess game');
            }

            rooms.delete(group);
            return message.send('Chess game ended');
        }

        if (input === 'start') {
            if (!room || room.status !== 'waiting') {
                return message.send('No waiting chess room');
            }
            if (room.players.white !== sender) {
                return message.send('Only the room creator can start the game');
            }
            if (!room.players.black) {
                return message.send('Waiting for Player 2. Use .chess join to join');
            }
            return startRoom(message, room);
        }
        if (room) {
            return message.send('A chess room already exists. Use .chess join to join it');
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
            `♟️ *CHESS ROOM CREATED*

*Player 1:* ${getName(sender)}

Waiting for Player 2.

Another member must type:
*.chess join*

_The game starts automatically_`
        );

    } catch (error) {
        console.error(error.response?.data || error.message);

        return message.send('Could not process chess command');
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
        const turn = room.board.turn() === 'w' ? 'White' : 'Black';
        if (player !== turn) {
            return message.send(`It is ${turn}'s turn`);
        }

        let result;
        try {
            result = room.board.move({
                from: move.slice(0, 2),
                to: move.slice(2, 4),
                promotion: move[4] || 'q'
            });
        } catch (error) {
            return message.send('Illegal move. Try another move');
        }

        if (!result) {
            return message.send('Illegal move. Try another move');
        }

        room.lastMove = {
            from: result.from,
            to: result.to
        };

        if (room.board.isGameOver()) {
            let outcome = 'Game over.';

            if (room.board.isCheckmate()) {
                const winner = room.board.turn() === 'w' ? 'Black' : 'White';
                outcome = `Checkmate! ${winner} wins!`;

            } else if (room.board.isStalemate()) {
                outcome = 'Draw by stalemate';

            } else if (room.board.isThreefoldRepetition()) {
                outcome = 'Draw by threefold repetition';

            } else if (room.board.isInsufficientMaterial()) {
                outcome = 'Draw by insufficient material';

            } else if (room.board.isDraw()) {
                outcome = 'The game is a draw';
            }

            const caption = getCaption(room, outcome);

            rooms.delete(group);

            return sendBoard(message, room, caption);
        }

        const next = room.board.turn() === 'w' ? 'White' : 'Black';

        return sendBoard(
            message,
            room,
            getCaption(room, `${player} played ${result.san}.\n\n${next}, your turn.`)
        );

    } catch (error) {
        console.error( error.response?.data || error.message);
    }
});

// ===== connectfor.js =====
const connect4Games = new Map();

Module({
  command: 'connect4',
  package: 'games',
  description: 'Start Connect Four'
})(async (message, match) => {
  if (!message.isGroup) return;
  const mention = message.raw.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
  if (!mention) return await message.send('_Please mention a user to challenge_');
  if (connect4Games.has(message.from)) return await message.send('A game is already in progress');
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
      message.send('_Game canceled: challenger did not accept in time_');
    }
  }, 60 * 1000);

  connect4Games.set(message.from, info);
  await message.send(`🎮 *Connect Four*\n\n${mention.split('@')[0]}\ntype *join* to accept challenge`, { mentions: [mention] });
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
    let str = '*🎯 Connect Four*\n\n';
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
        `\n🔴 <${player1.split('@')[0]}>\n🟡 <${player2.split('@')[0]}>\n\n🔴 *${player1.split('@')[0]}* starts`;
      return await message.send(view, { mentions: [player1, player2] });
    }
    return;
  }

  if (body === 'surrender') {
    if (sender !== player1 && sender !== player2) return;
    const opponent = sender === player1 ? player2 : player1;
    connect4Games.delete(message.from);
    return await message.send(`*${sender.split('@')[0]} surrendered\n${opponent.split('@')[0]} wins*`, { mentions: [sender, opponent] });
  }

  if (sender !== session.current) return;
  if (!/^[1-7]$/.test(body)) return await message.reply('Please reply with a column number between 1 and 7');
  const col = parseInt(body) - 1;
  for (let row = 6; row >= 0; row--) {
    if (!board[row][col]) {
      board[row][col] = sender === player1 ? '🔴' : '🟡';
      if (checkWin(board, board[row][col])) {
        const result = ctx(board) +
          `\n🔴 <${player1.split('@')[0]}>\n🟡 <${player2.split('@')[0]}>\n\n🎉 *${sender.split('@')[0]} wins*`;
        connect4Games.delete(message.from);
        return await message.send(result, { mentions: [player1, player2] });
      }

      if (board.every(r => r.every(cell => cell))) {
        const draw = ctx(board) +
          `\n🔴 <${player1.split('@')[0]}>\n🟡 <${player2.split('@')[0]}>\n\n🤝 *Its a draw*`;
        connect4Games.delete(message.from);
        return await message.send(draw, { mentions: [player1, player2] });
      }

      session.current = sender === player1 ? player2 : player1;
      const turn = ctx(board) +
        `\n🔴 <${player1.split('@')[0]}>\n🟡 <${player2.split('@')[0]}>\n\n🎯 *${session.current.split('@')[0]}'s turn*`;
      return await message.send(turn, { mentions: [player1, player2] });
    }
  }

  return await message.send('This column is full. Choose another one');
});

// ===== tictactoe.js =====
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
  description: 'TicTacToe game',
})(async (message, match) => {
  if (!message.isGroup) return;
  const input = match?.trim() || '';
  const is_ai = input === '--auto';
  if (games.has(message.from)) return await message.send('_A game is already running_');
  const mention = message.raw.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
  const reply = message.quoted?.sender;
  const opponent = mention || reply || (is_ai ? 'auto' : null);
  if (!opponent) return await message.send('_Please mention a user, reply to someone, or use --auto to play against bot_'); 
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
  const dis = `
🎮 *TicTacToe*

Turn ${session.game.activePlayer.split('@')[0]}...

${srt_r(session.game.displayBoard())}

▢ Room ID: ${session.id}
▢ Player ❎: ${session.game.p1.split('@')[0]}
▢ Player ⭕: ${session.is_ai ? 'Bot' : session.game.p2.split('@')[0]}
• use num (1-9)
• *surrender* to give up
`;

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
      await message.send(`🏳️ ${s_id.split('@')[0]} surrendered, Bot wins\n▢ Room ID: ${session.id}`);
      games.delete(message.from);
      return;
    } else if (!session.is_ai && [session.game.p1, session.game.p2].includes(s_id)) {
      const winner = s_id === session.game.p1 ? session.game.p2 : session.game.p1;
      await message.send(`🏳️ ${s_id.split('@')[0]} surrendered ${winner.split('@')[0]} wins\n▢ Room ID: ${session.id}`);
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
  if (!ok) return message.send('_Position is already taken_');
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
    status = winner === session.game.p1 ? `🎉 ${winner.split('@')[0]} wins` : '🎉 Bot wins';
    } else {
    status = `🎉 ${winner.split('@')[0]} wins`;
    }
  } else if (tie) {
    status = '🤝 Game ended in a draw';
  } else {
    if (session.is_ai) {
    status = session.game.activePlayer === session.game.p1 ? `🎲 Turn: ${session.game.activePlayer.split('@')[0]}` : '🎲 Turn: Bot';
    } else {
    status = `🎲 Turn: ${session.game.activePlayer.split('@')[0]}`;
    }
  }

  const dis = `
🎮 *TicTacToe*

${status}

${srt_r(session.game.displayBoard())}

▢ Room ID: ${session.id}
▢ Player ❎: ${session.game.p1.split('@')[0]}
▢ Player ⭕: ${session.is_ai ? 'Bot' : session.game.p2.split('@')[0]}
${!winner && !tie ? '• use number (1-9)\n• *surrender* to give up' : ''}
`;

  await message.send(dis);
  if (winner || tie) games.delete(message.from);
});
