// Основные константы
const CONTAINER_WIDTH = 800;
const CONTAINER_HEIGHT = 600;
const TANK_SIZE = 40;
const TANK_SPEED = 3; 
const BULLET_SPEED = 12; // Скорость пуль
const GAME_LOOP_INTERVAL = 20; // 50 кадров в секунду
const RELOAD_TIME = 700; // Время перезарядки (мс)
const RESPAWN_TIME = 3000; // 3 секунды возрождения
const WIN_SCORE = 5; // Сколько флагов нужно для победы
const MAX_RICOCHET = 3; // Максимальное количество отскоков пули

// Элементы DOM
const container = document.getElementById('game-container');
const score1Display = document.getElementById('score1');
const score2Display = document.getElementById('score2');
const gameMessage = document.getElementById('game-message');
const messageTitle = document.getElementById('message-title');
const messageText = document.getElementById('message-text');

// Глобальные переменные состояния
let tank1El, tank2El; 
let tank1Pos, tank2Pos; 
let bullets = [];
let score1 = 0; 
let score2 = 0;
let keysPressed = {}; 
let gameInterval;
let isGameRunning = false;
let walls = []; 

// Состояние игры (CTF)
let flag1El, flag2El; 
let flag1Pos, flag2Pos;
let tank1CarryingFlag = null; // null, 2 (вражеский флаг)
let tank2CarryingFlag = null; // null, 1 (вражеский флаг)
let tank1RespawnTimer = 0;
let tank2RespawnTimer = 0;

// Для индикаторов перезарядки
let tank1ReloadTimer = 0;
let tank2ReloadTimer = 0;

// Описание баз и флагов
const BASE1_POS = { x: 20, y: 20, width: 80, height: 80 };
const BASE2_POS = { x: CONTAINER_WIDTH - 100, y: CONTAINER_HEIGHT - 100, width: 80, height: 80 };
const START_POSITIONS = {
    P1: { x: BASE1_POS.x + 20, y: BASE1_POS.y + 20, rotation: 0 },
    P2: { x: BASE2_POS.x + 20, y: BASE2_POS.y + 20, rotation: 180 }
};

// Описание стен (расширенное)
const WALL_LAYOUT = [
    [150, 100, 50, 250], [600, 250, 50, 250],   
    [250, 400, 300, 30], [50, 500, 200, 30],    
    [550, 70, 200, 30], [350, 150, 100, 30], 
    [100, 300, 30, 80], [700, 200, 30, 80],
    [380, 250, 40, 100] // Центральный блок
];

// Управление 
const CONTROLS = {
    PLAYER1: { UP: 'w', DOWN: 's', LEFT: 'a', RIGHT: 'd', SHOOT: 'q' },
    PLAYER2: { UP: 'arrowup', DOWN: 'arrowdown', LEFT: 'arrowleft', RIGHT: 'arrowright', SHOOT: 'm' }
};

// --- Вспомогательные Функции Анимации и UI ---

function createExplosion(x, y, size = 30) {
    const explosionEl = document.createElement('div');
    explosionEl.classList.add('explosion');
    explosionEl.style.width = explosionEl.style.height = `${size}px`;
    explosionEl.style.left = `${x - size / 2}px`;
    explosionEl.style.top = `${y - size / 2}px`;
    container.appendChild(explosionEl);

    // Удалить элемент после завершения анимации
    setTimeout(() => explosionEl.remove(), 500);
}

function createRicochetSpark(x, y) {
    const sparkEl = document.createElement('div');
    sparkEl.classList.add('ricochet-spark');
    sparkEl.style.width = sparkEl.style.height = '10px';
    sparkEl.style.left = `${x - 5}px`;
    sparkEl.style.top = `${y - 5}px`;
    container.appendChild(sparkEl);
    
    setTimeout(() => sparkEl.remove(), 300);
}

function announce(message, playerID = 0) {
    const announcementEl = document.createElement('div');
    announcementEl.classList.add('game-announcement');
    announcementEl.textContent = message;
    if (playerID === 1) announcementEl.style.color = 'var(--tank-color-1-main)';
    if (playerID === 2) announcementEl.style.color = 'var(--tank-color-2-main)';
    
    container.appendChild(announcementEl);
    setTimeout(() => announcementEl.remove(), 1500);
}

function showRespawnTimer(playerID, time) {
    const tankEl = playerID === 1 ? tank1El : tank2El;
    const timerEl = tankEl.querySelector('.respawn-timer');
    timerEl.classList.add('active');
    timerEl.textContent = `Возрождение: ${(time / 1000).toFixed(1)}с`;
    tankEl.style.opacity = '0.5'; // Полупрозрачность при возрождении
}
function hideRespawnTimer(playerID) {
    const tankEl = playerID === 1 ? tank1El : tank2El;
    const timerEl = tankEl.querySelector('.respawn-timer');
    timerEl.classList.remove('active');
    tankEl.style.opacity = '1';
}

function showReloadIndicator(playerID) {
    const tankEl = playerID === 1 ? tank1El : tank2El;
    const indicatorEl = tankEl.querySelector('.reload-indicator');
    indicatorEl.classList.add('active');
}
function hideReloadIndicator(playerID) {
    const tankEl = playerID === 1 ? tank1El : tank2El;
    const indicatorEl = tankEl.querySelector('.reload-indicator');
    indicatorEl.classList.remove('active');
    // Сброс индикатора заполнения
    const fillEl = indicatorEl.querySelector('::after');
    if (fillEl) fillEl.style.width = '0%';
}
function updateReloadIndicator(playerID, timer) {
    const tankEl = playerID === 1 ? tank1El : tank2El;
    const indicatorEl = tankEl.querySelector('.reload-indicator');
    if (indicatorEl.classList.contains('active')) {
        const fillPercentage = (1 - (timer / RELOAD_TIME)) * 100;
        indicatorEl.style.setProperty('--fill-width', `${fillPercentage}%`); 
        
        // В CSS, вам нужно будет использовать эту переменную в псевдоэлементе. 
        // В чистом JS это сложно, поэтому мы будем обновлять width напрямую, если это возможно,
        // но для простоты анимации CSS будем полагаться на таймер JS.
    }
}


// --- Инициализация и Запуск ---

function createWalls() {
    walls = [];
    document.querySelectorAll('.wall').forEach(w => w.remove());
    
    WALL_LAYOUT.forEach(w => {
        const [x, y, width, height] = w;
        const wallElement = document.createElement('div');
        wallElement.classList.add('wall', 'game-object');
        wallElement.style.left = `${x}px`;
        wallElement.style.top = `${y}px`;
        wallElement.style.width = `${width}px`;
        wallElement.style.height = `${height}px`;
        container.appendChild(wallElement);
        // Добавляем к wall Rect объект для коллизий
        walls.push({ x, y, width, height, element: wallElement });
    });
}

function initGameObjects() {
    tank1El = document.getElementById('tank1');
    tank2El = document.getElementById('tank2');
    flag1El = document.getElementById('flag1');
    flag2El = document.getElementById('flag2');

    // Установка позиций баз
    document.getElementById('base1').style.left = `${BASE1_POS.x}px`;
    document.getElementById('base1').style.top = `${BASE1_POS.y}px`;
    document.getElementById('base2').style.left = `${BASE2_POS.x}px`;
    document.getElementById('base2').style.top = `${BASE2_POS.y}px`;
}

function resetFlags() {
    // Сброс позиций флагов на базы (центр базы - 10px для центрирования флага 20px)
    flag1Pos = { x: BASE1_POS.x + BASE1_POS.width / 2 - 10, y: BASE1_POS.y + BASE1_POS.height / 2 - 15 };
    flag2Pos = { x: BASE2_POS.x + BASE2_POS.width / 2 - 10, y: BASE2_POS.y + BASE2_POS.height / 2 - 15 };
    
    flag1El.style.display = 'block';
    flag2El.style.display = 'block';
    flag1El.style.boxShadow = '0 0 15px 5px rgba(255,255,0,0.7)'; // Вернуть свечение
    flag2El.style.boxShadow = '0 0 15px 5px rgba(255,255,0,0.7)'; 
    
    updateFlagPositions();

    tank1CarryingFlag = null;
    tank2CarryingFlag = null;
}

function initGame() {
    bullets.forEach(b => b.element.remove());
    bullets = [];
    keysPressed = {};
    tank1RespawnTimer = 0;
    tank2RespawnTimer = 0;
    tank1ReloadTimer = 0;
    tank2ReloadTimer = 0;
    
    initGameObjects();
    createWalls();
    resetFlags();

    tank1Pos = { ...START_POSITIONS.P1 };
    tank2Pos = { ...START_POSITIONS.P2 };
    updateTankPosition(tank1El, tank1Pos);
    updateTankPosition(tank2El, tank2Pos);
    
    tank1El.style.opacity = '1';
    tank2El.style.opacity = '1';

    hideRespawnTimer(1);
    hideRespawnTimer(2);
    hideReloadIndicator(1);
    hideReloadIndicator(2);
}

window.startGame = function() {
    if (isGameRunning && gameMessage.classList.contains('active')) {
        isGameRunning = true;
        gameMessage.classList.remove('active');
        gameInterval = setInterval(window.gameLoop, GAME_LOOP_INTERVAL);
        return;
    }
    
    initGame();
    score1 = 0;
    score2 = 0;
    updateUI();

    isGameRunning = true;
    gameMessage.classList.remove('active');

    clearInterval(gameInterval);
    gameInterval = setInterval(window.gameLoop, GAME_LOOP_INTERVAL);

    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('keyup', handleKeyUp);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
}

// --- Управление Танками ---

function handleKeyDown(e) {
    if (!isGameRunning) return; 
    
    const key = e.key.toLowerCase(); 
    keysPressed[key] = true;
    
    if (Object.values(CONTROLS.PLAYER1).includes(key) || Object.values(CONTROLS.PLAYER2).includes(key)) {
        e.preventDefault(); 
    }
    
    if (key === CONTROLS.PLAYER1.SHOOT && tank1RespawnTimer === 0 && tank1ReloadTimer === 0) {
        shoot(tank1Pos, 1);
        tank1ReloadTimer = RELOAD_TIME;
        showReloadIndicator(1);
    }
    if (key === CONTROLS.PLAYER2.SHOOT && tank2RespawnTimer === 0 && tank2ReloadTimer === 0) {
        shoot(tank2Pos, 2);
        tank2ReloadTimer = RELOAD_TIME;
        showReloadIndicator(2);
    }
}

function handleKeyUp(e) {
    keysPressed[e.key.toLowerCase()] = false;
}

function updateTank(tankElement, pos, controls, playerID) {
    if ((playerID === 1 && tank1RespawnTimer > 0) || (playerID === 2 && tank2RespawnTimer > 0)) return;
    
    let dx = 0;
    let dy = 0;
    let rotationChange = 0;

    if (keysPressed[controls.UP]) {
        dx += Math.cos(pos.rotation * Math.PI / 180) * TANK_SPEED;
        dy += Math.sin(pos.rotation * Math.PI / 180) * TANK_SPEED;
    }
    if (keysPressed[controls.DOWN]) {
        dx -= Math.cos(pos.rotation * Math.PI / 180) * TANK_SPEED * 0.5; 
        dy -= Math.sin(pos.rotation * Math.PI / 180) * TANK_SPEED * 0.5;
    }
    
    if (keysPressed[controls.LEFT]) {
        rotationChange -= 5;
    }
    if (keysPressed[controls.RIGHT]) {
        rotationChange += 5;
    }
    
    pos.rotation += rotationChange;

    let nextX = pos.x + dx;
    let nextY = pos.y + dy;

    // Проверка коллизии со стенами
    let tankRect = {x: nextX, y: pos.y, width: TANK_SIZE, height: TANK_SIZE};
    if (checkWallCollision(tankRect)) {
        nextX = pos.x; 
    }
    tankRect = {x: pos.x, y: nextY, width: TANK_SIZE, height: TANK_SIZE};
    if (checkWallCollision(tankRect)) {
        nextY = pos.y; 
    }

    pos.x = nextX;
    pos.y = nextY;

    // Ограничение границ поля
    pos.x = Math.max(0, Math.min(CONTAINER_WIDTH - TANK_SIZE, pos.x));
    pos.y = Math.max(0, Math.min(CONTAINER_HEIGHT - TANK_SIZE, pos.y));

    updateTankPosition(tankElement, pos);
}

function updateTankPosition(tankElement, pos) {
    tankElement.style.left = `${pos.x}px`;
    tankElement.style.top = `${pos.y}px`;
    tankElement.style.transform = `rotate(${pos.rotation}deg)`;
}

// --- Логика Флагов и CTF ---

function updateFlagPositions() {
    // Флаг 2 (Синий) несется танком 1 (Зеленый)
    if (tank1CarryingFlag === 2) {
        flag2Pos.x = tank1Pos.x + TANK_SIZE / 2 - 10;
        flag2Pos.y = tank1Pos.y - 30;
        flag2El.style.left = `${flag2Pos.x}px`;
        flag2El.style.top = `${flag2Pos.y}px`;
    } 
    // Флаг 1 (Зеленый) несется танком 2 (Синий)
    else if (tank2CarryingFlag === 1) {
        flag1Pos.x = tank2Pos.x + TANK_SIZE / 2 - 10;
        flag1Pos.y = tank2Pos.y - 30;
        flag1El.style.left = `${flag1Pos.x}px`;
        flag1El.style.top = `${flag1Pos.y}px`;
    }
    // Если флаги ничейные/на базе/лежат
    else {
        flag1El.style.left = `${flag1Pos.x}px`;
        flag1El.style.top = `${flag1Pos.y}px`;
        flag2El.style.left = `${flag2Pos.x}px`;
        flag2El.style.top = `${flag2Pos.y}px`;
    }
}

function checkCTFLogic() {
    const tank1Rect = { x: tank1Pos.x, y: tank1Pos.y, width: TANK_SIZE, height: TANK_SIZE };
    const tank2Rect = { x: tank2Pos.x, y: tank2Pos.y, width: TANK_SIZE, height: TANK_SIZE };
    
    // --- Игрок 1 ---
    
    // 1. Захват флага 2 (вражеский)
    if (tank1RespawnTimer === 0 && tank1CarryingFlag === null && checkAABBCollision(tank1Rect, {x: flag2Pos.x, y: flag2Pos.y, width: 20, height: 30})) {
        tank1CarryingFlag = 2;
        flag2El.style.display = 'none'; // Скрыть, пока несется
        announce("Игрок 1 захватил синий флаг!", 1);
    }
    
    // 2. Доставка флага 2 на базу 1
    if (tank1RespawnTimer === 0 && tank1CarryingFlag === 2 && checkAABBCollision(tank1Rect, BASE1_POS)) {
        score1 += 1;
        announce("ОЧКО! Игрок 1", 1);
        handleScore(1);
    }

    // --- Игрок 2 ---

    // 1. Захват флага 1 (вражеский)
    if (tank2RespawnTimer === 0 && tank2CarryingFlag === null && checkAABBCollision(tank2Rect, {x: flag1Pos.x, y: flag1Pos.y, width: 20, height: 30})) {
        tank2CarryingFlag = 1;
        flag1El.style.display = 'none';
        announce("Игрок 2 захватил зеленый флаг!", 2);
    }

    // 2. Доставка флага 1 на базу 2
    if (tank2RespawnTimer === 0 && tank2CarryingFlag === 1 && checkAABBCollision(tank2Rect, BASE2_POS)) {
        score2 += 1;
        announce("ОЧКО! Игрок 2", 2);
        handleScore(2);
    }
    
    // --- Возврат флагов (Если игрок касается своего флага, который лежит не на базе) ---
    // Игрок 1 коснулся своего флага 1, который лежит (ничейный)
    if (tank1RespawnTimer === 0 && tank2CarryingFlag === null && checkAABBCollision(tank1Rect, {x: flag1Pos.x, y: flag1Pos.y, width: 20, height: 30}) && !checkAABBCollision(flag1Pos, BASE1_POS)) {
        resetFlags();
        announce("Зеленый флаг возвращен!", 1);
    }
    // Игрок 2 коснулся своего флага 2, который лежит (ничейный)
    if (tank2RespawnTimer === 0 && tank1CarryingFlag === null && checkAABBCollision(tank2Rect, {x: flag2Pos.x, y: flag2Pos.y, width: 20, height: 30}) && !checkAABBCollision(flag2Pos, BASE2_POS)) {
        resetFlags();
        announce("Синий флаг возвращен!", 2);
    }
}

function handleScore(scorerID) {
    if (score1 >= WIN_SCORE || score2 >= WIN_SCORE) {
        endGame();
    } else {
        // Короткая пауза и сброс флагов
        isGameRunning = false;
        clearInterval(gameInterval);
        setTimeout(() => {
            resetFlags();
            isGameRunning = true;
            gameInterval = setInterval(window.gameLoop, GAME_LOOP_INTERVAL);
        }, 1000); 
    }
}

// --- Логика Стрельбы и Коллизии ---

function shoot(tankPos, playerID) {
    const barrelLength = TANK_SIZE / 2 + 20; 
    
    const startX = tankPos.x + TANK_SIZE / 2 + Math.cos(tankPos.rotation * Math.PI / 180) * barrelLength;
    const startY = tankPos.y + TANK_SIZE / 2 + Math.sin(tankPos.rotation * Math.PI / 180) * barrelLength;

    const bulletElement = document.createElement('div');
    bulletElement.classList.add('bullet', 'game-object');
    container.appendChild(bulletElement);

    const bulletData = {
        x: startX - 4, y: startY - 4, width: 8, height: 8,
        dx: Math.cos(tankPos.rotation * Math.PI / 180) * BULLET_SPEED,
        dy: Math.sin(tankPos.rotation * Math.PI / 180) * BULLET_SPEED,
        element: bulletElement,
        owner: playerID,
        ricochets: 0,
        maxRicochets: MAX_RICOCHET
    };

    bullets.push(bulletData);
}

function updateBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        
        let nextX = bullet.x + bullet.dx;
        let nextY = bullet.y + bullet.dy;

        const bulletRect = { x: nextX, y: nextY, width: 8, height: 8 };

        // 1. Проверка коллизии со стенами (с рикошетом)
        const ricocheted = checkWallRicochet(bullet, bulletRect);
        
        if (ricocheted) {
             // Рикошет был обработан, обновляем координаты пули
             nextX = bullet.x + bullet.dx;
             nextY = bullet.y + bullet.dy;
             
             if (bullet.ricochets >= bullet.maxRicochets) {
                 bullet.element.remove();
                 bullets.splice(i, 1);
                 createExplosion(bullet.x, bullet.y, 15);
                 continue;
             }
        }
        
        // 2. Проверка коллизии с границами
        if (nextX < 0 || nextX > CONTAINER_WIDTH - bullet.width || nextY < 0 || nextY > CONTAINER_HEIGHT - bullet.height) {
            bullet.element.remove();
            bullets.splice(i, 1);
            continue;
        }

        // 3. Проверка коллизии с танками (поражение)
        if (checkTankCollision(bullet, {x: nextX, y: nextY, width: 8, height: 8})) {
             bullet.element.remove();
             bullets.splice(i, 1);
             createExplosion(nextX + 4, nextY + 4);
             
             // Определяем, кто поражен
             const loserID = (bullet.owner === 1) ? 2 : 1; 
             playerHit(loserID);
             continue;
        }

        // 4. Обновление позиции
        bullet.x = nextX;
        bullet.y = nextY;
        bullet.element.style.left = `${bullet.x}px`;
        bullet.element.style.top = `${bullet.y}px`;
    }
}

function checkWallRicochet(bullet, nextRect) {
    let ricochetOccurred = false;
    
    // Проверяем коллизии с каждой стеной
    for (const wall of walls) {
        if (checkAABBCollision(nextRect, wall)) {
            let bouncedX = false;
            let bouncedY = false;

            // Если пуля ударилась о вертикальную сторону (смена DX)
            if (bullet.x + bullet.width <= wall.x || bullet.x >= wall.x + wall.width) {
                bullet.dx *= -1;
                bouncedX = true;
            } 
            
            // Если пуля ударилась о горизонтальную сторону (смена DY)
            if (bullet.y + bullet.height <= wall.y || bullet.y >= wall.y + wall.height) {
                bullet.dy *= -1;
                bouncedY = true;
            }

            if (bouncedX || bouncedY) {
                bullet.ricochets++;
                ricochetOccurred = true;
                // Создание искры рикошета в центре стены
                const cx = Math.max(wall.x, Math.min(bullet.x, wall.x + wall.width));
                const cy = Math.max(wall.y, Math.min(bullet.y, wall.y + wall.height));
                createRicochetSpark(cx, cy);
                
                // Перемещаем пулю, чтобы она не застряла в стене
                if(bouncedX) bullet.x += bullet.dx;
                if(bouncedY) bullet.y += bullet.dy;
                
                // Прерываем проверку, так как пуля отскочила
                break; 
            }
        }
    }
    return ricochetOccurred;
}


function playerHit(loserID) {
    const loserPos = loserID === 1 ? tank1Pos : tank2Pos;
    const loserEl = loserID === 1 ? tank1El : tank2El;
    
    // 1. Устанавливаем таймер возрождения
    if (loserID === 1) {
        tank1RespawnTimer = RESPAWN_TIME;
        tank1ReloadTimer = 0; // Сброс перезарядки
    } else {
        tank2RespawnTimer = RESPAWN_TIME;
        tank2ReloadTimer = 0;
    }
    
    hideTank(loserEl); // Скрыть танк
    
    // 2. Флаг падает на место поражения
    if (loserID === 1 && tank1CarryingFlag === 2) {
        tank1CarryingFlag = null;
        flag2Pos = { x: loserPos.x + TANK_SIZE/2 - 10, y: loserPos.y + TANK_SIZE/2 - 15 };
        flag2El.style.display = 'block';
        flag2El.style.boxShadow = '0 0 15px 5px var(--bullet-color)'; // Флаг светится, пока лежит
        announce("Синий флаг потерян!", 1);
    } else if (loserID === 2 && tank2CarryingFlag === 1) {
        tank2CarryingFlag = null;
        flag1Pos = { x: loserPos.x + TANK_SIZE/2 - 10, y: loserPos.y + TANK_SIZE/2 - 15 };
        flag1El.style.display = 'block';
        flag1El.style.boxShadow = '0 0 15px 5px var(--bullet-color)'; 
        announce("Зеленый флаг потерян!", 2);
    }
    
    // 3. Репозиционирование танка на базу для возрождения
    const startPos = loserID === 1 ? START_POSITIONS.P1 : START_POSITIONS.P2;
    Object.assign(loserPos, startPos);
    updateTankPosition(loserEl, loserPos);
}


// --- Общие Коллизии ---

function checkAABBCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width && 
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height && 
           rect1.y + rect1.height > rect2.y;
}

function checkWallCollision(objectRect) {
    for (const wall of walls) {
        if (checkAABBCollision(objectRect, wall)) {
            return true;
        }
    }
    return false;
}

function checkTankCollision(bullet, bulletRect) {
    // Танк 1
    const tank1Rect = { x: tank1Pos.x, y: tank1Pos.y, width: TANK_SIZE, height: TANK_SIZE };
    if (bullet.owner !== 1 && tank1RespawnTimer === 0 && checkAABBCollision(bulletRect, tank1Rect)) {
        return true;
    }
    
    // Танк 2
    const tank2Rect = { x: tank2Pos.x, y: tank2Pos.y, width: TANK_SIZE, height: TANK_SIZE };
    if (bullet.owner !== 2 && tank2RespawnTimer === 0 && checkAABBCollision(bulletRect, tank2Rect)) {
        return true;
    }

    return false;
}

// --- Обновление UI и Главный Цикл ---

function updateUI() {
    score1Display.textContent = `Игрок 1 (Зеленый): ${score1}`;
    score2Display.textContent = `Игрок 2 (Синий): ${score2}`;
}

function endGame() {
    isGameRunning = false;
    
    let winnerID = score1 > score2 ? 1 : 2;
    let winnerColor = winnerID === 1 ? 'span' : 'span class="p2"';
    
    messageTitle.textContent = `ИГРА ОКОНЧЕНА!`;
    messageText.innerHTML = `ПОБЕДИТЕЛЬ: <${winnerColor}>Игрок ${winnerID}</${winnerColor}>! <br>Финальный счет: ${score1} - ${score2}`;
    document.getElementById('start-button').textContent = "Начать заново";
    gameMessage.classList.add('active');
}

window.gameLoop = function() {
    if (!isGameRunning) return;

    // 1. Таймеры и индикаторы
    
    // Таймер возрождения Игрока 1
    if (tank1RespawnTimer > 0) {
        tank1RespawnTimer -= GAME_LOOP_INTERVAL;
        showRespawnTimer(1, tank1RespawnTimer);
        if (tank1RespawnTimer <= 0) {
            tank1RespawnTimer = 0;
            hideRespawnTimer(1);
        }
    }
    
    // Таймер перезарядки Игрока 1
    if (tank1ReloadTimer > 0) {
        tank1ReloadTimer -= GAME_LOOP_INTERVAL;
        updateReloadIndicator(1, tank1ReloadTimer);
        if (tank1ReloadTimer <= 0) {
            tank1ReloadTimer = 0;
            hideReloadIndicator(1);
        }
    }
    
    // Таймер возрождения Игрока 2
    if (tank2RespawnTimer > 0) {
        tank2RespawnTimer -= GAME_LOOP_INTERVAL;
        showRespawnTimer(2, tank2RespawnTimer);
        if (tank2RespawnTimer <= 0) {
            tank2RespawnTimer = 0;
            hideRespawnTimer(2);
        }
    }
    
    // Таймер перезарядки Игрока 2
    if (tank2ReloadTimer > 0) {
        tank2ReloadTimer -= GAME_LOOP_INTERVAL;
        updateReloadIndicator(2, tank2ReloadTimer);
        if (tank2ReloadTimer <= 0) {
            tank2ReloadTimer = 0;
            hideReloadIndicator(2);
        }
    }
    
    // 2. Движение и логика
    updateTank(tank1El, tank1Pos, CONTROLS.PLAYER1, 1); 
    updateTank(tank2El, tank2Pos, CONTROLS.PLAYER2, 2); 
    
    checkCTFLogic();
    updateFlagPositions();
    
    updateBullets();      
    
    updateUI();
}

document.addEventListener('DOMContentLoaded', () => {
    // Убедимся, что все элементы в HTML присутствуют перед запуском initGame
    initGame();
});