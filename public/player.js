const socket = io();
let currentPlayer = null;
let opponent = null;
let roomId = null;
let gameActive = false;
let board = Array(9).fill(null);
let scores = { X: 0, O: 0 };
let rematchRequested = false;

// Get room info from session storage (set by index.js)
const storedRoomId = sessionStorage.getItem('roomId');
if (storedRoomId) {
    roomId = storedRoomId;
}

// DOM elements
const boardElement = document.getElementById('board');
const statusElement = document.getElementById('status');
const scoreElement = document.getElementById('score');
const restartButton = document.getElementById('restart');
const rematchButton = document.getElementById('rematch');
const leaveButton = document.getElementById('leave');

// Initialize board
function createBoard() {
    if (!boardElement) return;
    boardElement.innerHTML = '';
    for (let i = 0; i < 9; i++) {
        const cell = document.createElement('div');
        cell.classList.add('cell');
        cell.dataset.index = i;
        cell.addEventListener('click', handleCellClick);
        boardElement.appendChild(cell);
    }
}

// Handle cell clicks
function handleCellClick(e) {
    if (!gameActive) {
        statusElement.textContent = 'Wait for game to start...';
        return;
    }
    
    const index = e.target.dataset.index;
    
    // Check if cell is empty and it's player's turn
    if (board[index] === null && currentPlayer && gameActive) {
        // Emit move to server
        socket.emit('make-move', {
            roomId,
            index: parseInt(index),
            symbol: currentPlayer
        });
    }
}

// Update board UI
function updateBoard(newBoard, currentTurn) {
    board = newBoard;
    const cells = document.querySelectorAll('.cell');
    
    cells.forEach((cell, i) => {
        cell.textContent = board[i] || '';
        cell.classList.remove('X-turn', 'O-turn', 'X', 'O');
        
        if (board[i] === 'X') {
            cell.classList.add('X');
        } else if (board[i] === 'O') {
            cell.classList.add('O');
        }
    });
    
    // Update turn indicator
    if (gameActive && currentTurn) {
        statusElement.textContent = `${currentTurn === 'X' ? 'Player 1 (X)' : 'Player 2 (O)'}'s turn`;
        if (currentTurn === currentPlayer) {
            statusElement.textContent += ' (Your turn)';
        }
        
        // Add turn class to cells
        cells.forEach(cell => {
            if (!cell.textContent) {
                cell.classList.add(`${currentTurn}-turn`);
            }
        });
    }
}

// Update score display
function updateScore() {
    if (scoreElement) {
        scoreElement.textContent = `Score: X ${scores.X} - ${scores.O} O`;
    }
}

// Show/hide game over buttons
function showGameOverButtons(show) {
    if (!restartButton || !rematchButton || !leaveButton) return;
    
    if (show) {
        restartButton.style.display = 'inline-block';
        rematchButton.style.display = 'inline-block';
        leaveButton.style.display = 'inline-block';
    } else {
        restartButton.style.display = 'none';
        rematchButton.style.display = 'none';
        leaveButton.style.display = 'none';
    }
}

// Reset rematch button state
function resetRematchButton() {
    if (!rematchButton) return;
    rematchRequested = false;
    rematchButton.textContent = 'Request Rematch';
    rematchButton.classList.remove('rematch-requested', 'rematch-pending');
    rematchButton.disabled = false;
}

// Check if we're in a private room waiting for opponent
if (roomId && !storedRoomId) {
    statusElement.textContent = 'Waiting for opponent to join...';
} else if (!roomId) {
    // If no room ID, go back to home
    statusElement.textContent = 'No game found. Redirecting...';
    setTimeout(() => {
        window.location.href = '/';
    }, 2000);
}

// Create board on load
createBoard();

// Socket event handlers
socket.on('player-assigned', (data) => {
    console.log('Player assigned:', data);
    currentPlayer = data.symbol;
    opponent = data.opponent;
    statusElement.textContent = `You are Player ${currentPlayer}. Game starting...`;
});

socket.on('game-start', (data) => {
    console.log('Game start:', data);
    roomId = data.roomId;
    gameActive = true;
    scores = data.scores || { X: 0, O: 0 };
    updateBoard(data.board, data.currentPlayer);
    updateScore();
    statusElement.textContent = `Game started! You are Player ${currentPlayer}`;
    showGameOverButtons(false);
    resetRematchButton();
    
    // Store room ID in session storage
    sessionStorage.setItem('roomId', roomId);
});

socket.on('move-made', (data) => {
    updateBoard(data.board, data.currentPlayer);
});

socket.on('game-over', (data) => {
    gameActive = false;
    updateBoard(data.board);
    scores = data.scores;
    updateScore();
    
    if (data.isDraw) {
        statusElement.textContent = "It's a draw!";
    } else if (data.winner === currentPlayer) {
        statusElement.textContent = "Congratulations! You win! 🎉";
    } else {
        statusElement.textContent = "Better luck next time! You lose.";
    }
    
    showGameOverButtons(true);
});

socket.on('game-restarted', (data) => {
    gameActive = true;
    scores = data.scores;
    updateBoard(data.board, data.currentPlayer);
    updateScore();
    statusElement.textContent = `Game restarted! You are Player ${currentPlayer}`;
    showGameOverButtons(false);
    resetRematchButton();
});

socket.on('rematch-requested', (data) => {
    if (data.player === currentPlayer) {
        rematchButton.textContent = 'Waiting for opponent...';
        rematchButton.disabled = true;
    } else {
        statusElement.textContent = 'Opponent requested a rematch!';
        if (!rematchRequested) {
            rematchButton.textContent = 'Accept Rematch';
            rematchButton.classList.add('rematch-pending');
        }
    }
    
    if (data.bothRequested) {
        statusElement.textContent = 'Rematch accepted! Starting new game...';
    }
});

socket.on('rematch-cancelled', (data) => {
    if (data.player !== currentPlayer) {
        statusElement.textContent = 'Opponent cancelled rematch';
        resetRematchButton();
    }
});

socket.on('rematch-start', (data) => {
    gameActive = true;
    updateBoard(data.board, data.currentPlayer);
    updateScore();
    statusElement.textContent = `Rematch started! You are Player ${currentPlayer}`;
    showGameOverButtons(false);
    resetRematchButton();
});

socket.on('player-left', (data) => {
    gameActive = false;
    statusElement.textContent = data.message;
    showGameOverButtons(false);
});

socket.on('opponent-disconnected', (data) => {
    gameActive = false;
    statusElement.textContent = data.message;
    showGameOverButtons(false);
});

socket.on('error', (message) => {
    console.error('Socket error:', message);
    statusElement.textContent = `Error: ${message}`;
});

// Restart button handler
if (restartButton) {
    restartButton.addEventListener('click', () => {
        socket.emit('restart-game', { roomId });
    });
}

// Rematch button handler
if (rematchButton) {
    rematchButton.addEventListener('click', () => {
        if (!rematchRequested) {
            rematchRequested = true;
            rematchButton.textContent = 'Rematch Requested';
            rematchButton.classList.add('rematch-requested');
            socket.emit('request-rematch', { roomId, symbol: currentPlayer });
        } else {
            // Cancel rematch request
            rematchRequested = false;
            rematchButton.textContent = 'Request Rematch';
            rematchButton.classList.remove('rematch-requested');
            socket.emit('cancel-rematch', { roomId, symbol: currentPlayer });
        }
    });
}

// Leave button handler
if (leaveButton) {
    leaveButton.addEventListener('click', () => {
        if (confirm('Are you sure you want to leave the game?')) {
            socket.emit('leave-game', { roomId });
            sessionStorage.removeItem('roomId');
            window.location.href = '/'; // Go back to home page
        }
    });
}

// Handle page unload
window.addEventListener('beforeunload', () => {
    if (roomId) {
        socket.emit('leave-game', { roomId });
    }
});