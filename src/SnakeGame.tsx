import { useState, useEffect, useRef, useCallback } from 'react';

// Types
interface Point {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

type GameState = 'start' | 'playing' | 'paused' | 'over';
type Difficulty = 'easy' | 'medium' | 'hard';

// Constants
const GRID_SIZE = 20;
const DIFFICULTY_SPEEDS: Record<Difficulty, number> = {
  easy: 150,
  medium: 100,
  hard: 60,
};

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameLoopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [gameState, setGameState] = useState<GameState>('start');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    return parseInt(localStorage.getItem('snakeHighScore') || '0');
  });
  const [cellSize, setCellSize] = useState(24);

  // Game data refs (to avoid re-renders during game loop)
  const snakeRef = useRef<Point[]>([]);
  const foodRef = useRef<Point>({ x: 10, y: 10 });
  const directionRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirectionRef = useRef<Point>({ x: 1, y: 0 });
  const particlesRef = useRef<Particle[]>([]);
  const foodPulseRef = useRef(0);
  const scoreRef = useRef(0);
  const gameStateRef = useRef<GameState>('start');
  const difficultyRef = useRef<Difficulty>('medium');

  // Keep refs in sync
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);

  // Calculate responsive cell size
  useEffect(() => {
    const updateSize = () => {
      const maxWidth = Math.min(480, window.innerWidth - 32);
      const size = Math.floor(maxWidth / GRID_SIZE);
      setCellSize(size);
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const spawnFood = useCallback(() => {
    const snake = snakeRef.current;
    let pos: Point;
    do {
      pos = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
    } while (snake.some(seg => seg.x === pos.x && seg.y === pos.y));
    foodRef.current = pos;
  }, []);

  const createParticles = useCallback((gx: number, gy: number) => {
    const cs = cellSize;
    const cx = gx * cs + cs / 2;
    const cy = gy * cs + cs / 2;
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 / 8) * i;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * (2 + Math.random() * 2),
        vy: Math.sin(angle) * (2 + Math.random() * 2),
        life: 1,
        size: 3 + Math.random() * 3,
        color: Math.random() > 0.5 ? '#f59e0b' : '#fbbf24',
      });
    }
  }, [cellSize]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cs = cellSize;
    const w = cs * GRID_SIZE;
    const h = cs * GRID_SIZE;

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cs, 0);
      ctx.lineTo(i * cs, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cs);
      ctx.lineTo(w, i * cs);
      ctx.stroke();
    }

    // Food with pulse animation
    foodPulseRef.current += 0.08;
    const pulse = Math.sin(foodPulseRef.current) * 2;
    const food = foodRef.current;
    const fx = food.x * cs + cs / 2;
    const fy = food.y * cs + cs / 2;
    const radius = cs / 2 - 3 + pulse;

    // Food glow
    const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, radius + 8);
    glow.addColorStop(0, 'rgba(245, 158, 11, 0.25)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(fx, fy, radius + 8, 0, Math.PI * 2);
    ctx.fill();

    // Food body
    const foodGrad = ctx.createRadialGradient(fx - 2, fy - 2, 0, fx, fy, radius);
    foodGrad.addColorStop(0, '#fbbf24');
    foodGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = foodGrad;
    ctx.beginPath();
    ctx.arc(fx, fy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    const snake = snakeRef.current;
    const dir = directionRef.current;

    snake.forEach((seg, i) => {
      const x = seg.x * cs;
      const y = seg.y * cs;
      const pad = 1;

      if (i === 0) {
        // Head with gradient
        const grad = ctx.createRadialGradient(
          x + cs / 2, y + cs / 2, 0,
          x + cs / 2, y + cs / 2, cs / 2
        );
        grad.addColorStop(0, '#34d399');
        grad.addColorStop(1, '#10b981');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 6);
        ctx.fill();

        // Eyes
        const eyeSize = Math.max(2, cs / 8);
        ctx.fillStyle = '#0f172a';
        let e1x: number, e1y: number, e2x: number, e2y: number;

        if (dir.x === 1) {
          e1x = x + cs * 0.7; e1y = y + cs * 0.3;
          e2x = x + cs * 0.7; e2y = y + cs * 0.7;
        } else if (dir.x === -1) {
          e1x = x + cs * 0.3; e1y = y + cs * 0.3;
          e2x = x + cs * 0.3; e2y = y + cs * 0.7;
        } else if (dir.y === -1) {
          e1x = x + cs * 0.3; e1y = y + cs * 0.3;
          e2x = x + cs * 0.7; e2y = y + cs * 0.3;
        } else {
          e1x = x + cs * 0.3; e1y = y + cs * 0.7;
          e2x = x + cs * 0.7; e2y = y + cs * 0.7;
        }

        ctx.beginPath();
        ctx.arc(e1x, e1y, eyeSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e2x, e2y, eyeSize, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Body segments with fading opacity
        const alpha = 1 - (i / snake.length) * 0.4;
        ctx.fillStyle = `rgba(16, 185, 129, ${alpha})`;
        ctx.beginPath();
        ctx.roundRect(x + pad + 1, y + pad + 1, cs - (pad + 1) * 2, cs - (pad + 1) * 2, 4);
        ctx.fill();
      }
    });

    // Particles
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);
    particlesRef.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      p.vx *= 0.95;
      p.vy *= 0.95;

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, [cellSize]);

  const update = useCallback(() => {
    if (gameStateRef.current !== 'playing') return;

    directionRef.current = { ...nextDirectionRef.current };
    const dir = directionRef.current;
    const snake = snakeRef.current;

    const head: Point = {
      x: snake[0].x + dir.x,
      y: snake[0].y + dir.y,
    };

    // Wall collision
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      setGameState('over');
      return;
    }

    // Self collision
    if (snake.some(seg => seg.x === head.x && seg.y === head.y)) {
      setGameState('over');
      return;
    }

    snake.unshift(head);

    // Food collision
    const food = foodRef.current;
    if (head.x === food.x && head.y === food.y) {
      const newScore = scoreRef.current + 10;
      scoreRef.current = newScore;
      setScore(newScore);

      createParticles(food.x, food.y);

      // Update high score
      if (newScore > parseInt(localStorage.getItem('snakeHighScore') || '0')) {
        localStorage.setItem('snakeHighScore', newScore.toString());
        setHighScore(newScore);
      }

      spawnFood();
    } else {
      snake.pop();
    }

    draw();
  }, [draw, createParticles, spawnFood]);

  // Animation loop for particles/food pulse when not in game loop
  const animateIdle = useCallback(() => {
    if (gameStateRef.current === 'playing') return;
    draw();
    if (particlesRef.current.length > 0) {
      animFrameRef.current = requestAnimationFrame(animateIdle);
    }
  }, [draw]);

  const startGame = useCallback(() => {
    const mid = Math.floor(GRID_SIZE / 2);
    snakeRef.current = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    directionRef.current = { x: 1, y: 0 };
    nextDirectionRef.current = { x: 1, y: 0 };
    scoreRef.current = 0;
    particlesRef.current = [];
    setScore(0);
    spawnFood();
    setGameState('playing');
  }, [spawnFood]);

  // Game loop management
  useEffect(() => {
    if (gameState === 'playing') {
      if (gameLoopRef.current) clearInterval(gameLoopRef.current);
      gameLoopRef.current = setInterval(update, DIFFICULTY_SPEEDS[difficulty]);
    } else {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
        gameLoopRef.current = null;
      }
    }
    return () => {
      if (gameLoopRef.current) clearInterval(gameLoopRef.current);
    };
  }, [gameState, difficulty, update]);

  // Restart game loop when difficulty changes during play
  useEffect(() => {
    if (gameState === 'playing') {
      if (gameLoopRef.current) clearInterval(gameLoopRef.current);
      gameLoopRef.current = setInterval(update, DIFFICULTY_SPEEDS[difficulty]);
    }
  }, [difficulty, gameState, update]);

  // Draw on cell size change
  useEffect(() => {
    draw();
  }, [cellSize, draw]);

  // Food pulse animation
  useEffect(() => {
    let frame: number;
    const pulse = () => {
      if (gameStateRef.current !== 'playing') {
        draw();
      }
      frame = requestAnimationFrame(pulse);
    };
    frame = requestAnimationFrame(pulse);
    return () => cancelAnimationFrame(frame);
  }, [draw]);

  // Keyboard controls
  useEffect(() => {
    const handleKeydown = (e: KeyboardEvent) => {
      const dir = directionRef.current;

      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          if (dir.y !== 1) nextDirectionRef.current = { x: 0, y: -1 };
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          if (dir.y !== -1) nextDirectionRef.current = { x: 0, y: 1 };
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          if (dir.x !== 1) nextDirectionRef.current = { x: -1, y: 0 };
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          if (dir.x !== -1) nextDirectionRef.current = { x: 1, y: 0 };
          break;
        case ' ':
          e.preventDefault();
          if (gameStateRef.current === 'start' || gameStateRef.current === 'over') {
            startGame();
          } else if (gameStateRef.current === 'playing') {
            setGameState('paused');
          } else if (gameStateRef.current === 'paused') {
            setGameState('playing');
          }
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          if (gameStateRef.current !== 'start') startGame();
          break;
      }
    };

    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [startGame]);

  // Touch/swipe controls on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!touchStartRef.current) return;
      const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
      const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (Math.max(absDx, absDy) < 20) return;

      const dir = directionRef.current;
      if (absDx > absDy) {
        const newX = dx > 0 ? 1 : -1;
        if (dir.x !== -newX) nextDirectionRef.current = { x: newX, y: 0 };
      } else {
        const newY = dy > 0 ? 1 : -1;
        if (dir.y !== -newY) nextDirectionRef.current = { x: 0, y: newY };
      }

      touchStartRef.current = null;
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchend', handleTouchEnd);
    };
  }, []);

  const handleDirectionButton = (x: number, y: number) => {
    const dir = directionRef.current;
    if (dir.x === -x && dir.y === -y) return;
    if (dir.x === x && dir.y === y) return;
    nextDirectionRef.current = { x, y };
  };

  const togglePause = () => {
    if (gameState === 'playing') setGameState('paused');
    else if (gameState === 'paused') setGameState('playing');
  };

  const canvasSize = cellSize * GRID_SIZE;

  return (
    <div className="flex flex-col items-center gap-3 p-4 w-full max-w-[540px] select-none">
      {/* Header */}
      <div className="flex items-center justify-between w-full px-2">
        <h1 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-amber-400 bg-clip-text text-transparent">
          🐍 SNAKE
        </h1>
        <div className="flex gap-4">
          <div className="text-center">
            <div className="text-[0.6rem] uppercase tracking-wider text-slate-400">Score</div>
            <div className="text-lg font-bold text-emerald-400 tabular-nums">{score}</div>
          </div>
          <div className="text-center">
            <div className="text-[0.6rem] uppercase tracking-wider text-slate-400">Best</div>
            <div className="text-lg font-bold text-amber-400 tabular-nums">{highScore}</div>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex items-center justify-between w-full px-2">
        <div className="flex gap-1 bg-slate-800 p-1 rounded-xl">
          {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
            <button
              key={d}
              onClick={() => setDifficulty(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide transition-all duration-200 ${
                difficulty === d
                  ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            onClick={togglePause}
            disabled={gameState !== 'playing' && gameState !== 'paused'}
            className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center hover:bg-emerald-500 transition-all duration-200 disabled:opacity-40 disabled:hover:bg-slate-800 active:scale-95"
            title="Pause (Space)"
          >
            {gameState === 'paused' ? '▶' : '⏸'}
          </button>
          <button
            onClick={startGame}
            disabled={gameState === 'start'}
            className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center hover:bg-emerald-500 transition-all duration-200 disabled:opacity-40 disabled:hover:bg-slate-800 active:scale-95"
            title="Restart (R)"
          >
            ↺
          </button>
        </div>
      </div>

      {/* Game Board */}
      <div className="relative rounded-2xl overflow-hidden shadow-2xl shadow-black/40 ring-1 ring-slate-700/50">
        <canvas
          ref={canvasRef}
          width={canvasSize}
          height={canvasSize}
          className="block"
        />

        {/* Start Overlay */}
        <div
          className={`absolute inset-0 bg-slate-900/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-2xl transition-opacity duration-300 ${
            gameState === 'start' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="text-3xl font-extrabold bg-gradient-to-r from-emerald-400 to-amber-400 bg-clip-text text-transparent">
            SNAKE
          </div>
          <p className="text-slate-400 text-sm">Use arrow keys or swipe to play</p>
          <button
            onClick={startGame}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold shadow-lg shadow-emerald-500/30 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-emerald-500/40 transition-all duration-200 active:translate-y-0"
          >
            Play
          </button>
        </div>

        {/* Pause Overlay */}
        <div
          className={`absolute inset-0 bg-slate-900/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-2xl transition-opacity duration-300 ${
            gameState === 'paused' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="text-3xl font-extrabold text-amber-400">PAUSED</div>
          <p className="text-slate-400 text-sm">Press Space or tap to resume</p>
          <button
            onClick={togglePause}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold shadow-lg shadow-emerald-500/30 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0"
          >
            Resume
          </button>
        </div>

        {/* Game Over Overlay */}
        <div
          className={`absolute inset-0 bg-slate-900/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-2xl transition-opacity duration-300 ${
            gameState === 'over' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="text-3xl font-extrabold text-red-400">GAME OVER</div>
          <p className="text-slate-400 text-sm">Score: {score}</p>
          {score >= highScore && score > 0 && (
            <p className="text-amber-400 text-xs font-semibold animate-pulse">🏆 New High Score!</p>
          )}
          <button
            onClick={startGame}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold shadow-lg shadow-emerald-500/30 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0"
          >
            Play Again
          </button>
        </div>
      </div>

      {/* Mobile Touch Controls */}
      <div className="hidden max-[540px]:grid grid-cols-3 gap-2 mt-2 justify-items-center">
        <div></div>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDirectionButton(0, -1); }}
          className="w-16 h-16 rounded-2xl bg-slate-800 text-white text-2xl flex items-center justify-center active:bg-emerald-500 active:scale-90 transition-all duration-100 shadow-lg"
        >
          ▲
        </button>
        <div></div>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDirectionButton(-1, 0); }}
          className="w-16 h-16 rounded-2xl bg-slate-800 text-white text-2xl flex items-center justify-center active:bg-emerald-500 active:scale-90 transition-all duration-100 shadow-lg"
        >
          ◀
        </button>
        <div></div>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDirectionButton(1, 0); }}
          className="w-16 h-16 rounded-2xl bg-slate-800 text-white text-2xl flex items-center justify-center active:bg-emerald-500 active:scale-90 transition-all duration-100 shadow-lg"
        >
          ▶
        </button>
        <div></div>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDirectionButton(0, 1); }}
          className="w-16 h-16 rounded-2xl bg-slate-800 text-white text-2xl flex items-center justify-center active:bg-emerald-500 active:scale-90 transition-all duration-100 shadow-lg"
        >
          ▼
        </button>
        <div></div>
      </div>

      {/* Footer hint */}
      <p className="text-slate-500 text-xs text-center hidden max-[540px]:block">
        Swipe on the board or use buttons to move
      </p>
      <p className="text-slate-500 text-xs text-center max-[540px]:hidden">
        Arrow keys / WASD to move • Space to pause • R to restart
      </p>
    </div>
  );
}
