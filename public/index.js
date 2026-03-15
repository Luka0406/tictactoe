const socket = io();

// DOM elementi
const randomModeCard = document.getElementById('random-mode');
const privateModeCard = document.getElementById('private-mode');
const joinModeCard = document.getElementById('join-mode');
const roomCodeInput = document.getElementById('room-code');
const joinBtn = document.querySelector('.join-btn');
const loadingDiv = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const roomInfoDiv = document.getElementById('room-info');
const roomCodeDisplay = document.getElementById('room-code-display');
const copyCodeBtn = document.getElementById('copy-code');
const cancelRoomBtn = document.getElementById('cancel-room');

let currentRoomId = null;
let searchingForGame = false;

// Provera da li su svi elementi pronađeni
console.log('randomModeCard:', randomModeCard);
console.log('privateModeCard:', privateModeCard);
console.log('joinModeCard:', joinModeCard);
console.log('joinBtn:', joinBtn);

// Random game
if (randomModeCard) {
    randomModeCard.addEventListener('click', () => {
        if (searchingForGame) return;
        
        searchingForGame = true;
        loadingDiv.classList.remove('hidden');
        loadingText.textContent = 'Searching for opponent...';
        
        socket.emit('join-random-queue');
    });
} else {
    console.error('Element #random-mode nije pronađen!');
}

// Create private room
if (privateModeCard) {
    privateModeCard.addEventListener('click', () => {
        if (searchingForGame) return;
        
        searchingForGame = true;
        loadingDiv.classList.remove('hidden');
        loadingText.textContent = 'Creating private room...';
        
        socket.emit('create-private-room');
    });
} else {
    console.error('Element #private-mode nije pronađen!');
}

// Join private room
if (joinBtn && roomCodeInput) {
    joinBtn.addEventListener('click', () => {
        const code = roomCodeInput.value.trim().toUpperCase();
        
        if (code.length !== 6) {
            alert('Please enter a valid 6-character room code');
            return;
        }
        
        if (searchingForGame) return;
        
        searchingForGame = true;
        loadingDiv.classList.remove('hidden');
        loadingText.textContent = 'Joining room...';
        
        socket.emit('join-private-room', { inviteCode: code });
    });
} else {
    console.error('Join button ili room code input nije pronađen!');
}

// Enter key in room code input
if (roomCodeInput) {
    roomCodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && joinBtn) {
            joinBtn.click();
        }
    });
}

// Copy room code
if (copyCodeBtn && roomCodeDisplay) {
    copyCodeBtn.addEventListener('click', () => {
        const code = roomCodeDisplay.textContent;
        navigator.clipboard.writeText(code).then(() => {
            copyCodeBtn.textContent = '✅';
            setTimeout(() => {
                copyCodeBtn.textContent = '📋';
            }, 2000);
        });
    });
}

// Cancel room
if (cancelRoomBtn) {
    cancelRoomBtn.addEventListener('click', () => {
        if (currentRoomId) {
            socket.emit('cancel-private-room', { roomId: currentRoomId });
        } else {
            // Just leave queue
            socket.emit('leave-random-queue');
            resetUI();
        }
    });
}

// Socket event handlers
socket.on('room-created', (data) => {
    console.log('Room created:', data);
    currentRoomId = data.roomId;
    
    loadingDiv.classList.add('hidden');
    roomInfoDiv.classList.remove('hidden');
    if (roomCodeDisplay) {
        roomCodeDisplay.textContent = data.inviteCode;
    }
});

socket.on('room-cancelled', () => {
    resetUI();
    alert('Room cancelled');
});

socket.on('game-start', (data) => {
    console.log('Game starting:', data);
    // Redirect to player page with room info
    sessionStorage.setItem('roomId', data.roomId);
    sessionStorage.setItem('players', JSON.stringify(data.players));
    window.location.href = '/player';
});

socket.on('error', (message) => {
    console.error('Socket error:', message);
    alert(message);
    resetUI();
});

// Reset UI to initial state
function resetUI() {
    searchingForGame = false;
    currentRoomId = null;
    loadingDiv.classList.add('hidden');
    roomInfoDiv.classList.add('hidden');
    if (roomCodeInput) {
        roomCodeInput.value = '';
    }
}

// Handle page unload
window.addEventListener('beforeunload', () => {
    if (searchingForGame) {
        socket.emit('leave-random-queue');
    }
    if (currentRoomId) {
        socket.emit('cancel-private-room', { roomId: currentRoomId });
    }
});