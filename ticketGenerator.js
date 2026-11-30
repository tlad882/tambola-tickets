// Authentic 3x9 Tambola / Housie Ticket Generator
// Rules:
// - 3 rows x 9 columns = 27 cells
// - Exactly 5 numbers per row (15 numbers total)
// - Each column has 1 to 3 numbers, sorted ascending top-to-bottom
// - Col 0: 1-9, Col 1: 10-19, ..., Col 7: 70-79, Col 8: 80-90

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getColumnRange(col) {
  const min = col === 0 ? 1 : col * 10;
  const max = col === 8 ? 90 : col * 10 + 9;
  const nums = [];
  for (let n = min; n <= max; n++) nums.push(n);
  return nums;
}

export function generateSingleGrid() {
  // Repeat until valid 3x9 layout (fast: usually succeeds in 1-2 tries)
  for (let attempt = 0; attempt < 200; attempt++) {
    // 1. Decide how many numbers each column gets (each 1..3, total = 15)
    const colCounts = Array(9).fill(1);
    let remaining = 6;
    while (remaining > 0) {
      const c = Math.floor(Math.random() * 9);
      if (colCounts[c] < 3) {
        colCounts[c]++;
        remaining--;
      }
    }

    // 2. Assign row positions so every row has exactly 5 numbers
    const layout = Array.from({ length: 3 }, () => Array(9).fill(false));
    const rowCounts = [0, 0, 0];

    // Place 3-count columns first, then 2-count, then 1-count
    const colsOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => colCounts[b] - colCounts[a]);
    let valid = true;

    for (const c of colsOrder) {
      const count = colCounts[c];
      if (count === 3) {
        for (let r = 0; r < 3; r++) {
          layout[r][c] = true;
          rowCounts[r]++;
        }
      } else {
        // Pick `count` rows with the fewest assigned numbers so far (randomized ties)
        const candidateRows = shuffle([0, 1, 2])
          .filter((r) => rowCounts[r] < 5)
          .sort((a, b) => rowCounts[a] - rowCounts[b]);
        if (candidateRows.length < count) {
          valid = false;
          break;
        }
        for (let i = 0; i < count; i++) {
          const r = candidateRows[i];
          layout[r][c] = true;
          rowCounts[r]++;
        }
      }
    }

    if (!valid || rowCounts[0] !== 5 || rowCounts[1] !== 5 || rowCounts[2] !== 5) {
      continue;
    }

    // 3. Fill numbers per column sorted ascending top-to-bottom
    const grid = Array.from({ length: 3 }, () => Array(9).fill(null));
    for (let c = 0; c < 9; c++) {
      const pool = shuffle(getColumnRange(c)).slice(0, colCounts[c]).sort((a, b) => a - b);
      let idx = 0;
      for (let r = 0; r < 3; r++) {
        if (layout[r][c]) {
          grid[r][c] = pool[idx++];
        }
      }
    }
    return grid;
  }
  throw new Error('Failed to generate valid Tambola grid');
}

export function gridSignature(grid) {
  return grid.flat().map((v) => (v === null ? '_' : v)).join(',');
}

export function parseEmployeeList(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const players = [];
  lines.forEach((line, index) => {
    // Supports: "Name, EMP001", "Name	EMP001", "Name - EMP001", "Name | EMP001", or just "Name"
    let name = line;
    let empId = '';
    if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim());
      name = parts[0] || '';
      empId = parts[1] || '';
    } else if (line.includes(',')) {
      const parts = line.split(',').map((p) => p.trim());
      name = parts[0] || '';
      empId = parts[1] || '';
    } else if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      name = parts[0] || '';
      empId = parts[1] || '';
    } else if (line.includes(' - ')) {
      const parts = line.split(' - ').map((p) => p.trim());
      name = parts[0] || '';
      empId = parts[1] || '';
    }
    if (!name) return;
    if (!empId) {
      empId = `EMP${String(index + 1).padStart(3, '0')}`;
    }
    players.push({
      id: `player_${index + 1}_${Date.now()}`,
      name,
      empId
    });
  });
  return players;
}

export function generateTicketsForPlayers(players, eventPrefix = 'TMB') {
  const seen = new Set();
  const cleanPrefix = (eventPrefix || 'TMB').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) || 'TMB';

  return players.map((player, idx) => {
    const tickets = [];
    for (let t = 1; t <= 2; t++) {
      let grid = generateSingleGrid();
      let sig = gridSignature(grid);
      while (seen.has(sig)) {
        grid = generateSingleGrid();
        sig = gridSignature(grid);
      }
      seen.add(sig);
      const randCode = Math.floor(1000 + Math.random() * 9000);
      const ticketId = `${cleanPrefix}-${String(idx + 1).padStart(3, '0')}-T${t}-${randCode}`;
      tickets.push({ ticketId, grid, label: `Ticket ${t} of 2` });
    }
    return {
      ...player,
      tickets
    };
  });
}

// Render a player's Set-of-2 Ticket Sheet onto a crisp high-res PNG Blob
export function renderPlayerSheetToBlob(playerSet, eventName, theme) {
  return new Promise((resolve) => {
    const width = 1100;
    const height = 860;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Outer decorative border
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    // Top Event Banner
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(22, 22, width - 44, 96);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(eventName || 'Corporate Tambola Event', 48, 68);

    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`Player: ${playerSet.name}   |   Employee ID: ${playerSet.empId}`, 48, 100);

    // Badge on top right
    ctx.fillStyle = theme.accent;
    ctx.fillRect(width - 220, 44, 174, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SET OF 2 TICKETS', width - 133, 75);

    // Draw both tickets
    playerSet.tickets.forEach((ticket, tIdx) => {
      const startY = 148 + tIdx * 342;
      const startX = 48;
      const gridW = width - 96;
      const cellW = gridW / 9;
      const cellH = 82;

      // Ticket Sub-header bar
      ctx.fillStyle = theme.cellEmpty;
      ctx.fillRect(startX, startY, gridW, 44);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(startX, startY, gridW, 44);

      ctx.fillStyle = theme.text;
      ctx.font = 'bold 19px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${ticket.label}  •  ${playerSet.name} (${playerSet.empId})`, startX + 16, startY + 28);

      ctx.textAlign = 'right';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(`ID: ${ticket.ticketId}`, startX + gridW - 16, startY + 28);

      // 3x9 Grid
      const gridTop = startY + 44;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          const val = ticket.grid[r][c];
          const x = startX + c * cellW;
          const y = gridTop + r * cellH;

          ctx.fillStyle = val !== null ? theme.cellFilled : '#f8fafc';
          ctx.fillRect(x, y, cellW, cellH);

          ctx.strokeStyle = theme.border;
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cellW, cellH);

          if (val !== null) {
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(val), x + cellW / 2, y + cellH / 2 + 2);
            ctx.textBaseline = 'alphabetic';
          }
        }
      }
    });

    // Footer
    ctx.fillStyle = '#64748b';
    ctx.font = '500 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Generated by Tambola Event Manager • Unique Verified Ticket Set', width / 2, height - 30);

    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
