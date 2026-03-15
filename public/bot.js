const boardElement = document.getElementById('board')
const statusEl = document.getElementById('status')

let board = [
    [0,0,0],
    [0,0,0],
    [0,0,0]
]

const next = () => {
    let x = 0, o = 0
    for(let i=0;i<3;i++)
        for(let j=0;j<3;j++){
            if(board[i][j] === 1) x++
            else if(board[i][j] === -1) o++
        }
    return x > o ? -1 : 1
}

const winner = (b = board) => {
    const lines = [...b]
    for(let i=0;i<3;i++)
        lines.push([b[0][i],b[1][i],b[2][i]])
    lines.push([b[0][0],b[1][1],b[2][2]])
    lines.push([b[0][2],b[1][1],b[2][0]])
    for(const line of lines){
        if(line[0]===1 && line[1]===1 && line[2]===1) return 1
        if(line[0]===-1 && line[1]===-1 && line[2]===-1) return -1
    }
    return 0
}

const check = (b = board) => {
    if(winner(b) !== 0) return true
    for(let i=0;i<3;i++)
        for(let j=0;j<3;j++)
            if(b[i][j] === 0) return false
    return true
}

const possibleActions = (b = board) => {
    const actions = []
    for(let i=0;i<3;i++)
        for(let j=0;j<3;j++)
            if(b[i][j]===0) actions.push([i,j])
    return actions
}

const result = (b, action, player) => {
    const newBoard = b.map(row => [...row])
    newBoard[action[0]][action[1]] = player
    return newBoard
}

const maxPlay = (b) => {
    if(check(b)) return winner(b)
    let v = -Infinity
    for(const action of possibleActions(b))
        v = Math.max(v, minPlay(result(b, action, 1)))
    return v
}

const minPlay = (b) => {
    if(check(b)) return winner(b)
    let v = Infinity
    for(const action of possibleActions(b))
        v = Math.min(v, maxPlay(result(b, action, -1)))
    return v
}

const minimax = () => {
    if(check()) return null
    const player = next()
    let best = null
    if(player === 1){
        let value = -Infinity
        for(const action of possibleActions(board)){
            const v = minPlay(result(board, action, 1))
            if(v > value){ value=v; best=action }
        }
    } else {
        let value = Infinity
        for(const action of possibleActions(board)){
            const v = maxPlay(result(board, action, -1))
            if(v < value){ value=v; best=action }
        }
    }
    return best
}

const playBot = () => {
    const best = minimax()
    if(!best) return
    const el = document.querySelector(`[data-row="${best[0]}"][data-col="${best[1]}"]`)
    board[best[0]][best[1]] = -1
    el.innerHTML = 'O'
    updateStatus()
}

const playEvent = (i,j) => {
    if(board[i][j] !== 0) return
    if(next() !== 1) return
    const el = document.querySelector(`[data-row="${i}"][data-col="${j}"]`)
    if(!el) return
    board[i][j] = 1
    el.innerHTML = 'X'
    if(check()) return updateStatus()
    playBot()
}

const updateStatus = () => {
    const w = winner()
    if(w === 1) statusEl.innerText = "You win!"
    else if(w === -1) statusEl.innerText = "Bot wins!"
    else if(check()) statusEl.innerText = "Draw"
    else statusEl.innerText = "Your turn"
}

const restart = () => {
    board = [
        [0,0,0],
        [0,0,0],
        [0,0,0]
    ]
    boardElement.innerHTML = ''
    statusEl.innerText = "Your turn"
    for(let i=0;i<3;i++)
        for(let j=0;j<3;j++){
            const element = document.createElement('div')
            element.className = 'cell'
            element.dataset.row = i
            element.dataset.col = j
            element.addEventListener('click', () => playEvent(i,j))
            boardElement.appendChild(element)
        }
}

// Initialize board
restart()
document.getElementById('restart').addEventListener('click', restart)