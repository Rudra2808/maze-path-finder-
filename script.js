// ------------------------------------------------------
// Maze Runner – BFS Shortest Path Visualizer (Vanilla JS)
// ------------------------------------------------------

// Color configuration for rendering
const COLORS = {
    wall: "#000000",
    empty: "#ffffff",
    visited: "#bfdbfe",
    frontier: "#fb923c",
    path: "#22c55e",
    start: "#2563eb",
    end: "#dc2626",
    gridLine: "#e5e7eb",
    canvasBg: "#f9fafb",
  };
  
  // Global DOM references
  let canvas, ctx;
  let startBfsBtn, resetTraversalBtn, resetSampleBtn, applyCustomMazeBtn;
  let speedSlider, speedValueLabel;
  let mazeTextarea, errorMessageEl, stepCounterEl, statusTextEl, mazeSizeLabel;
  
  // Maze state
  let maze = []; // 2D array of 0 (free) / 1 (wall)
  let rows = 0;
  let cols = 0;
  
  // Fixed start & end
  let startCell = { row: 0, col: 0 };
  let endCell = { row: 0, col: 0 };
  
  // BFS state
  let visited = [];
  let parent = [];
  let queue = [];
  let frontierSet = new Set(); // cells currently in the queue (frontier)
  let pathCells = []; // ordered shortest path cells from start to end
  let pathSet = new Set(); // for O(1) lookup when drawing
  let pathIndex = 0; // for path animation
  let stepCount = 0;
  let reachedEnd = false;
  
  // Animation state
  let animationState = "idle"; // "idle" | "bfs" | "path"
  let lastTimestamp = 0;
  
  // -----------------------------
  // Sample Maze Definition (10x15)
  // -----------------------------
  //
  // 0 -> free path, 1 -> wall
  // Start  : (0, 0) top-left
  // End    : (9, 14) bottom-right
  //
  const SAMPLE_MAZE = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    [0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0],
    [0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    [0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0],
  ];
  
  // Utility: deep copy of a 2D array
  function clone2DArray(arr) {
    return arr.map((row) => row.slice());
  }
  
  // -----------------------------
  // Initialization
  // -----------------------------
  
  document.addEventListener("DOMContentLoaded", () => {
    // Grab DOM elements
    canvas = document.getElementById("mazeCanvas");
    ctx = canvas.getContext("2d");
  
    startBfsBtn = document.getElementById("startBfsBtn");
    resetTraversalBtn = document.getElementById("resetTraversalBtn");
    resetSampleBtn = document.getElementById("resetSampleBtn");
    applyCustomMazeBtn = document.getElementById("applyCustomMazeBtn");
  
    speedSlider = document.getElementById("speedSlider");
    speedValueLabel = document.getElementById("speedValue");
    mazeTextarea = document.getElementById("mazeTextarea");
    errorMessageEl = document.getElementById("errorMessage");
    stepCounterEl = document.getElementById("stepCounter");
    statusTextEl = document.getElementById("statusText");
    mazeSizeLabel = document.getElementById("mazeSizeLabel");
  
    // Load sample maze initially
    loadSampleMaze();
    fillTextareaWithCurrentMaze();
    updateSpeedLabel();
    attachEventListeners();
  
    // Start animation loop
    requestAnimationFrame(animationLoop);
  });
  
  // -----------------------------
  // Event Listeners & Handlers
  // -----------------------------
  
  function attachEventListeners() {
    startBfsBtn.addEventListener("click", handleStartBfs);
    resetTraversalBtn.addEventListener("click", handleResetTraversal);
    resetSampleBtn.addEventListener("click", handleResetSampleMaze);
    applyCustomMazeBtn.addEventListener("click", handleApplyCustomMaze);
    speedSlider.addEventListener("input", updateSpeedLabel);
  
    canvas.addEventListener("click", handleCanvasClick);
    window.addEventListener("resize", () => {
      // In case canvas size is responsive, re-draw on resize
      drawMaze();
    });
  }
  
  function handleStartBfs() {
    clearError();
    if (!maze || rows === 0 || cols === 0) {
      setError("Maze is not initialized.");
      return;
    }
  
    // Basic validation: start/end must be free
    if (maze[startCell.row][startCell.col] === 1 || maze[endCell.row][endCell.col] === 1) {
      setError("Start or End cell is a wall. Please ensure both are free cells (0).");
      return;
    }
  
    if (animationState !== "idle") {
      // Avoid starting while animation is in progress
      return;
    }
  
    resetTraversalState();
    initializeBfs();
    animationState = "bfs";
    lastTimestamp = 0;
    updateStatus("Running BFS... (visualizing layer-by-layer search)");
    setControlsWhileRunning(true);
  }
  
  function handleResetTraversal() {
    clearError();
    resetTraversalState();
    updateStatus("Traversal state reset. Edit the maze or click “Start BFS”.");
    drawMaze();
  }
  
  function handleResetSampleMaze() {
    clearError();
    loadSampleMaze();
    fillTextareaWithCurrentMaze();
    resetTraversalState();
    updateStatus("Sample Maze reloaded. Ready for BFS.");
    drawMaze();
  }
  
  function handleApplyCustomMaze() {
    clearError();
    if (animationState !== "idle") {
      setError("Please wait for the current animation to finish or reset before applying a new maze.");
      return;
    }
  
    const text = mazeTextarea.value.trim();
    if (!text) {
      setError("Maze input is empty. Please enter a valid 0/1 grid.");
      return;
    }
  
    const parseResult = parseMazeFromText(text);
    if (!parseResult.ok) {
      setError(parseResult.error);
      return;
    }
  
    maze = parseResult.grid;
    rows = maze.length;
    cols = maze[0].length;
    startCell = { row: 0, col: 0 };
    endCell = { row: rows - 1, col: cols - 1 };
  
    // Validate start and end cells
    if (maze[startCell.row][startCell.col] === 1 || maze[endCell.row][endCell.col] === 1) {
      setError(
        "Invalid maze: Start (top-left) and End (bottom-right) cells must both be 0 (free path)."
      );
      return;
    }
  
    updateMazeSizeLabel();
    resetTraversalState();
    updateStatus("Custom maze applied. Click “Start BFS” to visualize.");
    drawMaze();
  }
  
  function handleCanvasClick(event) {
    if (animationState !== "idle") {
      // Do not allow editing during animation
      return;
    }
    if (!maze || rows === 0 || cols === 0) return;
  
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
  
    const cellWidth = canvas.width / cols;
    const cellHeight = canvas.height / rows;
  
    const col = Math.floor(x / cellWidth);
    const row = Math.floor(y / cellHeight);
  
    if (row < 0 || row >= rows || col < 0 || col >= cols) return;
  
    // Keep start and end cells always free
    if ((row === startCell.row && col === startCell.col) || (row === endCell.row && col === endCell.col)) {
      return;
    }
  
    // Toggle between wall (1) and free (0)
    maze[row][col] = maze[row][col] === 1 ? 0 : 1;
  
    // Reset traversal state when editing structure
    resetTraversalState();
    updateStatus("Maze edited. Click “Start BFS” to visualize the new configuration.");
    fillTextareaWithCurrentMaze(); // keep textarea in sync
    drawMaze();
  }
  
  // -----------------------------
  // Maze Management & Parsing
  // -----------------------------
  
  function loadSampleMaze() {
    maze = clone2DArray(SAMPLE_MAZE);
    rows = maze.length;
    cols = maze[0].length;
    startCell = { row: 0, col: 0 };
    endCell = { row: rows - 1, col: cols - 1 };
  // Ensure traversal-related arrays match the new maze dimensions
  // before the first draw, otherwise drawMaze may access undefined
  // indices (e.g., visited[r][c]) and throw an error.
  resetTraversalState();
    updateMazeSizeLabel();
    drawMaze();
  }
  
  function updateMazeSizeLabel() {
    if (!mazeSizeLabel) return;
    mazeSizeLabel.textContent = `${rows} × ${cols} grid`;
  }
  
  // Convert current maze to text and put into textarea
  function fillTextareaWithCurrentMaze() {
    if (!mazeTextarea || !maze || rows === 0) return;
  
    const lines = maze.map((row) => row.join(" "));
    mazeTextarea.value = lines.join("\n");
  }
  
  // Parse text into 2D 0/1 array with validation
  function parseMazeFromText(text) {
    const rawLines = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  
    if (rawLines.length === 0) {
      return { ok: false, error: "Maze is empty. Please provide at least one row." };
    }
  
    const grid = [];
    let expectedCols = null;
  
    for (let r = 0; r < rawLines.length; r++) {
      const line = rawLines[r];
  
      // Allow both space-separated digits and continuous digits
      let tokens;
      if (line.indexOf(" ") !== -1) {
        tokens = line.split(/\s+/);
      } else {
        tokens = line.split("");
      }
  
      if (tokens.length === 0) {
        return { ok: false, error: `Row ${r + 1} is empty.` };
      }
  
      if (expectedCols === null) {
        expectedCols = tokens.length;
      } else if (tokens.length !== expectedCols) {
        return {
          ok: false,
          error: `Maze must be rectangular. Row ${r + 1} has ${tokens.length} columns, expected ${expectedCols}.`,
        };
      }
  
      const rowArr = [];
      for (let c = 0; c < tokens.length; c++) {
        const ch = tokens[c];
        if (ch !== "0" && ch !== "1") {
          return {
            ok: false,
            error: `Invalid character '${ch}' at row ${r + 1}, column ${c + 1}. Only 0 and 1 are allowed.`,
          };
        }
        rowArr.push(ch === "0" ? 0 : 1);
      }
      grid.push(rowArr);
    }
  
    return { ok: true, grid };
  }
  
  // -----------------------------
  // BFS Core Logic
  // -----------------------------
  
  // Initialize BFS data structures
  function initializeBfs() {
    visited = Array.from({ length: rows }, () => Array(cols).fill(false));
    parent = Array.from({ length: rows }, () => Array(cols).fill(null));
    queue = [];
    frontierSet.clear();
    pathCells = [];
    pathSet.clear();
    pathIndex = 0;
    stepCount = 0;
    reachedEnd = false;
    updateStepCounter();
  
    // Enqueue start cell
    visited[startCell.row][startCell.col] = true;
    queue.push({ row: startCell.row, col: startCell.col });
    frontierSet.add(cellKey(startCell.row, startCell.col));
  }
  
  // Perform one BFS expansion step
  function bfsStep() {
    if (queue.length === 0) {
      // No path
      if (!reachedEnd) {
        animationState = "idle";
        updateStatus("No path exists from Start to End in this maze.");
        setControlsWhileRunning(false);
      }
      return;
    }
  
    const current = queue.shift();
    const { row, col } = current;
    frontierSet.delete(cellKey(row, col));
    stepCount++;
    updateStepCounter();
  
    // If we reached the end, build path and switch to path animation
    if (row === endCell.row && col === endCell.col) {
      reachedEnd = true;
      buildPathFromParents();
      if (pathCells.length > 0) {
        animationState = "path";
        pathIndex = 0;
        updateStatus("Shortest path found! Animating the path from End to Start.");
      } else {
        animationState = "idle";
        updateStatus("End reached but could not reconstruct a path.");
        setControlsWhileRunning(false);
      }
      return;
    }
  
    // 4-directional neighbors: up, down, left, right
    const directions = [
      { dr: -1, dc: 0 },
      { dr: 1, dc: 0 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 1 },
    ];
  
    for (const { dr, dc } of directions) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isInsideMaze(nr, nc)) continue;
      if (maze[nr][nc] === 1) continue; // wall
      if (visited[nr][nc]) continue;
  
      visited[nr][nc] = true;
      parent[nr][nc] = { row, col };
      queue.push({ row: nr, col: nc });
      frontierSet.add(cellKey(nr, nc));
    }
  }
  
  // Reconstruct shortest path using parent pointers
  function buildPathFromParents() {
    pathCells = [];
    pathSet.clear();
  
    let cur = { row: endCell.row, col: endCell.col };
    const keyEnd = cellKey(cur.row, cur.col);
  
    // If end was never visited, no path
    if (!parent[cur.row][cur.col] && !(cur.row === startCell.row && cur.col === startCell.col)) {
      return;
    }
  
    while (cur) {
      pathCells.push(cur);
      pathSet.add(cellKey(cur.row, cur.col));
      if (cur.row === startCell.row && cur.col === startCell.col) {
        break;
      }
      cur = parent[cur.row][cur.col];
    }
  
    pathCells.reverse();
  }
  
  // Perform one step of path animation
  function pathStep() {
    if (pathIndex >= pathCells.length) {
      animationState = "idle";
      updateStatus("Path animation complete. You can reset or edit the maze.");
      setControlsWhileRunning(false);
      return;
    }
  
    const cell = pathCells[pathIndex];
    pathSet.add(cellKey(cell.row, cell.col));
    pathIndex++;
  }
  
  // -----------------------------
  // Animation Loop
  // -----------------------------
  
  // Map speed slider [1..5] to a frame interval in ms
  function getCurrentStepIntervalMs() {
    const value = parseInt(speedSlider.value, 10);
    switch (value) {
      case 1:
        return 350;
      case 2:
        return 250;
      case 3:
        return 160;
      case 4:
        return 90;
      case 5:
        return 45;
      default:
        return 160;
    }
  }
  
  function animationLoop(timestamp) {
    requestAnimationFrame(animationLoop);
  
    const interval = getCurrentStepIntervalMs();
    if (!lastTimestamp) {
      lastTimestamp = timestamp;
    }
    const delta = timestamp - lastTimestamp;
  
    if (delta >= interval) {
      lastTimestamp = timestamp;
  
      if (animationState === "bfs") {
        bfsStep();
      } else if (animationState === "path") {
        pathStep();
      }
    }
  
    // Draw every frame for smoothness
    drawMaze();
  }
  
  // -----------------------------
  // Rendering
  // -----------------------------
  
  function drawMaze() {
    if (!ctx || !maze || rows === 0 || cols === 0) return;
  
    // Ensure canvas internal size matches displayed size for crispness
    const displayWidth = canvas.clientWidth || canvas.width;
    const displayHeight = canvas.clientHeight || canvas.height;
    if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
      canvas.width = displayWidth;
      canvas.height = displayHeight;
    }
  
    ctx.fillStyle = COLORS.canvasBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  
    const cellWidth = canvas.width / cols;
    const cellHeight = canvas.height / rows;
  
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellWidth;
        const y = r * cellHeight;
  
        let fillColor = COLORS.empty;
        const key = cellKey(r, c);
  
        if (maze[r][c] === 1) {
          fillColor = COLORS.wall;
        } else if (pathSet.has(key)) {
          fillColor = COLORS.path;
        } else if (frontierSet.has(key)) {
          fillColor = COLORS.frontier;
        } else if (visited[r][c]) {
          fillColor = COLORS.visited;
        } else {
          fillColor = COLORS.empty;
        }
  
        // Start and End override other colors
        if (r === startCell.row && c === startCell.col) {
          fillColor = COLORS.start;
        } else if (r === endCell.row && c === endCell.col) {
          fillColor = COLORS.end;
        }
  
        ctx.fillStyle = fillColor;
        ctx.fillRect(x, y, cellWidth, cellHeight);
  
        // Draw subtle grid lines
        ctx.strokeStyle = COLORS.gridLine;
        ctx.lineWidth = 0.7;
        ctx.strokeRect(x, y, cellWidth, cellHeight);
      }
    }
  }
  
  // -----------------------------
  // Helpers & UI Updates
  // -----------------------------
  
  function cellKey(r, c) {
    return `${r},${c}`;
  }
  
  function isInsideMaze(r, c) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
  }
  
  function resetTraversalState() {
    visited = Array.from({ length: rows }, () => Array(cols).fill(false));
    parent = Array.from({ length: rows }, () => Array(cols).fill(null));
    queue = [];
    frontierSet.clear();
    pathCells = [];
    pathSet.clear();
    pathIndex = 0;
    stepCount = 0;
    reachedEnd = false;
    animationState = "idle";
    lastTimestamp = 0;
    updateStepCounter();
    setControlsWhileRunning(false);
  }
  
  function updateStepCounter() {
    if (stepCounterEl) {
      stepCounterEl.textContent = stepCount.toString();
    }
  }
  
  function setError(message) {
    if (errorMessageEl) {
      errorMessageEl.textContent = message;
    }
    if (statusTextEl) {
      statusTextEl.textContent = message;
    }
  }
  
  function clearError() {
    if (errorMessageEl) {
      errorMessageEl.textContent = "";
    }
  }
  
  function updateStatus(message) {
    if (statusTextEl) {
      statusTextEl.textContent = message;
    }
  }
  
  function setControlsWhileRunning(isRunning) {
    if (startBfsBtn) startBfsBtn.disabled = isRunning;
    if (resetSampleBtn) resetSampleBtn.disabled = isRunning;
    if (applyCustomMazeBtn) applyCustomMazeBtn.disabled = isRunning;
    // Reset traversal is allowed even while running; it will stop the visualization logically
  }
  
  function updateSpeedLabel() {
    const val = parseInt(speedSlider.value, 10);
    let label = "Medium";
    if (val === 1) label = "Very Slow";
    else if (val === 2) label = "Slow";
    else if (val === 3) label = "Medium";
    else if (val === 4) label = "Fast";
    else if (val === 5) label = "Very Fast";
  
    if (speedValueLabel) {
      speedValueLabel.textContent = label;
    }
  }