const { Server } = require("socket.io");
const express = require("express");
const { createServer } = require("http");
const { generateRoomId, checkWinner } = require("./lib/utils")
const app = express();

// Middleware
app.use(express.static("public"));
app.set("view engine", "ejs");

// Routes
app.get("/", (req, res) => res.render("index"));
app.get("/bot", (req, res) => res.render("bot"));
app.get("/player", (req, res) => res.render("player"));
app.get("/friend", (req, res) => res.render("friend"));
app.get("/room/:roomId", (req, res) => {
    res.render("game", { roomId: req.params.roomId, isCreator: true });
});
app.use((req, res) => res.render("404"));

// Create HTTP server and attach Socket.IO
const httpServer = createServer(app);
const io = new Server(httpServer);

// Store active games and waiting players
const waitingPlayers = [];
const activeGames = new Map(); // roomId -> game state
const playerRooms = new Map(); // socketId -> roomId

io.on("connection", (socket) => {
    console.log("User connected: " + socket.id);

    // Handle random matchmaking
    socket.on('find-random-match', () => {
        waitingPlayers.push(socket);
        console.log(`Player ${socket.id} added to queue. Queue size: ${waitingPlayers.length}`);
        
        if (waitingPlayers.length >= 2) {
            const player1 = waitingPlayers.shift();
            const player2 = waitingPlayers.shift();
            const roomId = generateRoomId();
            
            // Join both players to the room
            player1.join(roomId);
            player2.join(roomId);
            
            // Store room info
            playerRooms.set(player1.id, roomId);
            playerRooms.set(player2.id, roomId);
            
            // Initialize game
            const gameState = {
                board: Array(9).fill(null),
                currentPlayer: 'X',
                players: {
                    [player1.id]: { symbol: 'X', ready: true },
                    [player2.id]: { symbol: 'O', ready: true }
                },
                gameActive: true,
                moves: 0,
                winner: null,
                isDraw: false
            };
            activeGames.set(roomId, gameState);
            
            // Notify both players
            io.to(roomId).emit('game-start', {
                roomId,
                players: {
                    player1: player1.id,
                    player2: player2.id
                },
                yourSymbol: null // Will be set individually
            });
            
            // Send individual symbol info
            io.to(player1.id).emit('your-symbol', 'X');
            io.to(player2.id).emit('your-symbol', 'O');
            
            io.to(roomId).emit('turn-update', 'X');
            
            console.log(`Match found! Room ${roomId} created with players ${player1.id} and ${player2.id}`);
        }
    });

    // Handle creating a friend game
    socket.on('create-friend-game', () => {
        const roomId = generateRoomId();
        socket.join(roomId);
        playerRooms.set(socket.id, roomId);
        
        // Initialize game waiting for second player
        const gameState = {
            board: Array(9).fill(null),
            currentPlayer: 'X',
            players: {
                [socket.id]: { symbol: 'X', ready: true }
            },
            gameActive: false,
            moves: 0,
            winner: null,
            isDraw: false
        };
        activeGames.set(roomId, gameState);
        
        socket.emit('game-created', { roomId });
        console.log(`Friend game created: ${roomId} by ${socket.id}`);
    });

    // Handle joining a friend game
    socket.on('join-friend-game', ({ roomId }) => {
        const gameState = activeGames.get(roomId);
        
        if (!gameState) {
            socket.emit('join-error', 'Room not found');
            return;
        }
        
        if (Object.keys(gameState.players).length >= 2) {
            socket.emit('join-error', 'Room is full');
            return;
        }
        
        // Join the room
        socket.join(roomId);
        playerRooms.set(socket.id, roomId);
        
        // Update game state
        gameState.players[socket.id] = { symbol: 'O', ready: true };
        gameState.gameActive = true;
        activeGames.set(roomId, gameState);
        
        // Notify both players
        io.to(roomId).emit('game-start', {
            roomId,
            players: {
                player1: Object.keys(gameState.players)[0],
                player2: socket.id
            }
        });
        
        // Send individual symbol info
        const player1Id = Object.keys(gameState.players)[0];
        io.to(player1Id).emit('your-symbol', 'X');
        io.to(socket.id).emit('your-symbol', 'O');
        
        io.to(roomId).emit('turn-update', 'X');
        
        console.log(`Player ${socket.id} joined friend game ${roomId}`);
    });

    // Handle making a move
    socket.on('make-move', ({ roomId, index }) => {
        const gameState = activeGames.get(roomId);
        const playerSymbol = gameState?.players[socket.id]?.symbol;
        
        if (!gameState || !gameState.gameActive) {
            socket.emit('move-error', 'Game is not active');
            return;
        }
        
        // Check if it's player's turn
        if (playerSymbol !== gameState.currentPlayer) {
            socket.emit('move-error', 'Not your turn');
            return;
        }
        
        // Check if move is valid
        if (gameState.board[index] !== null) {
            socket.emit('move-error', 'Invalid move');
            return;
        }
        
        // Make the move
        gameState.board[index] = playerSymbol;
        gameState.moves++;
        
        // First broadcast the move to update the board
        io.to(roomId).emit('move-made', {
            board: gameState.board,
            index,
            symbol: playerSymbol
        });
        
        // Check for win or draw
        const winner = checkWinner(gameState.board);
        const isDraw = !winner && gameState.moves === 9;
        
        if (winner || isDraw) {
            gameState.gameActive = false;
            gameState.winner = winner;
            gameState.isDraw = isDraw;
            
            // Send game over event with results
            io.to(roomId).emit('game-over', {
                winner: winner,
                isDraw: isDraw,
                winningSymbol: winner,
                lastMove: {
                    index,
                    symbol: playerSymbol
                }
            });
        } else {
            // Switch turns
            gameState.currentPlayer = playerSymbol === 'X' ? 'O' : 'X';
            
            // Send turn update
            io.to(roomId).emit('turn-update', gameState.currentPlayer);
        }
        
        activeGames.set(roomId, gameState);
    });

    // Handle rematch request
    socket.on('request-rematch', ({ roomId }) => {
        const gameState = activeGames.get(roomId);
        
        if (!gameState) {
            socket.emit('rematch-error', 'Game not found');
            return;
        }
        
        // Initialize or update rematch status
        if (!gameState.rematch) {
            gameState.rematch = {};
        }
        
        gameState.rematch[socket.id] = true;
        
        // Check if both players want rematch
        const players = Object.keys(gameState.players);
        const bothWantRematch = players.every(playerId => gameState.rematch[playerId]);
        
        if (bothWantRematch) {
            // Reset the game
            gameState.board = Array(9).fill(null);
            gameState.currentPlayer = 'X';
            gameState.gameActive = true;
            gameState.moves = 0;
            gameState.winner = null;
            gameState.isDraw = false;
            gameState.rematch = {};
            
            // Swap symbols for fairness
            const player1Id = players[0];
            const player2Id = players[1];
            
            // Alternate who gets X
            if (gameState.players[player1Id].symbol === 'X') {
                gameState.players[player1Id].symbol = 'O';
                gameState.players[player2Id].symbol = 'X';
            } else {
                gameState.players[player1Id].symbol = 'X';
                gameState.players[player2Id].symbol = 'O';
            }
            
            activeGames.set(roomId, gameState);
            
            // Notify both players of rematch start
            io.to(roomId).emit('rematch-accepted', {
                board: gameState.board,
                currentPlayer: gameState.currentPlayer
            });
            
            // Send updated symbols
            io.to(player1Id).emit('your-symbol', gameState.players[player1Id].symbol);
            io.to(player2Id).emit('your-symbol', gameState.players[player2Id].symbol);
            
            io.to(roomId).emit('turn-update', gameState.currentPlayer);
        } else {
            // Notify that player wants rematch
            socket.to(roomId).emit('player-requests-rematch');
        }
    });

    // Handle leaving queue
    socket.on('leave-queue', () => {
        const index = waitingPlayers.indexOf(socket);
        if (index !== -1) {
            waitingPlayers.splice(index, 1);
            console.log(`Player ${socket.id} left the queue`);
        }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
        console.log('User disconnected: ' + socket.id);
        
        // Remove from waiting queue
        const queueIndex = waitingPlayers.indexOf(socket);
        if (queueIndex !== -1) {
            waitingPlayers.splice(queueIndex, 1);
        }
        
        // Handle active game disconnection
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const gameState = activeGames.get(roomId);
            if (gameState) {
                // Notify other player
                socket.to(roomId).emit('player-disconnected', 'Opponent disconnected');
                activeGames.delete(roomId);
            }
            playerRooms.delete(socket.id);
        }
    });
});

// Start server
const PORT = 3000;
httpServer.listen(PORT, () => console.log(`Listening on ${PORT}...`));