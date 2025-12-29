/**
 * Calls Processor - Browser version
 * Processes HTML files containing call data (placed and received)
 */

// Parse duration string from HTML (e.g., "PT16S" -> seconds, "PT1M30S" -> seconds)
export function parseDuration(durationStr) {
  if (!durationStr) return 0;

  // Format: PT1H2M3S or PT2M3S or PT3S
  const match = durationStr.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;

  const hours = parseInt(match[1] || 0, 10);
  const minutes = parseInt(match[2] || 0, 10);
  const seconds = parseInt(match[3] || 0, 10);

  return hours * 3600 + minutes * 60 + seconds;
}

// Format seconds to HH:MM:SS
export function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

// Extract receiver name/number and call type from filename
function extractCallInfo(filename) {
  const baseName = filename.replace('.html', '').split('/').pop();

  const placedMatch = baseName.match(/^(.+?) - Placed -/);
  if (placedMatch) {
    return { receiver: placedMatch[1].trim(), type: 'Placed' };
  }

  const receivedMatch = baseName.match(/^(.+?) - Received -/);
  if (receivedMatch) {
    return { receiver: receivedMatch[1].trim(), type: 'Received' };
  }

  return { receiver: 'Unknown', type: 'Unknown' };
}

// Extract date from filename
function extractDateFromFilename(filename) {
  const match = filename.match(/(\d{4}-\d{2}-\d{2})T/);
  if (match) {
    return match[1];
  }
  return null;
}

// Check if a date falls within the filter criteria
function isDateInRange(dateStr, config) {
  const d = new Date(dateStr);

  if (config.year !== null) {
    if (d.getFullYear() !== config.year) return false;
    if (config.month !== null && (d.getMonth() + 1) !== config.month) return false;
  }

  if (config.startDate && d < new Date(config.startDate)) return false;
  if (config.endDate && d > new Date(config.endDate)) return false;

  return true;
}

// Get group key based on grouping mode
function getGroupKey(dateStr, groupBy) {
  const date = new Date(dateStr);

  switch (groupBy) {
    case 'daily':
      return dateStr;
    case 'weekly': {
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(date);
      monday.setDate(diff);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      return `${monday.toISOString().split('T')[0]} to ${sunday.toISOString().split('T')[0]}`;
    }
    case 'monthly':
      return dateStr.substring(0, 7);
    case 'yearly':
      return dateStr.substring(0, 4);
    default:
      return null;
  }
}

// Parse a call HTML file content
function parseCallFile(filename, content) {
  // Check if this is a missed call
  if (content.includes('Missed call')) {
    return null;
  }

  // Extract duration
  const durationMatch = content.match(/<abbr class="duration" title="([^"]+)"/);
  if (!durationMatch) {
    return null;
  }

  // Extract date from HTML
  const dateMatch = content.match(/<abbr class="published" title="([^"]+)"/);
  let dateStr = null;
  let fullDateTime = null;

  if (dateMatch) {
    fullDateTime = dateMatch[1];
    const isoMatch = fullDateTime.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      dateStr = isoMatch[1];
    }
  }

  if (!dateStr) {
    dateStr = extractDateFromFilename(filename);
  }

  if (!dateStr) {
    return null;
  }

  const { receiver, type } = extractCallInfo(filename);
  const durationSeconds = parseDuration(durationMatch[1]);

  return {
    receiver,
    type,
    date: dateStr,
    fullDateTime: fullDateTime || dateStr,
    durationSeconds,
    durationFormatted: formatDuration(durationSeconds),
  };
}

// Main processing function
export function processCalls(files, config = {}) {
  const { year = null, month = null, startDate = null, endDate = null, groupBy = null } = config;

  const filterConfig = { year, month, startDate, endDate };

  // Filter call files
  const callFiles = Object.entries(files).filter(([name]) =>
    (name.includes(' - Placed -') || name.includes(' - Received -')) && name.endsWith('.html')
  );

  // Process each file
  const records = [];
  let skipped = 0;
  let placedCount = 0;
  let receivedCount = 0;

  for (const [filename, content] of callFiles) {
    const record = parseCallFile(filename, content);

    if (!record) {
      skipped++;
      continue;
    }

    if (!isDateInRange(record.date, filterConfig)) {
      continue;
    }

    records.push(record);

    if (record.type === 'Placed') placedCount++;
    if (record.type === 'Received') receivedCount++;
  }

  // Sort by date
  records.sort((a, b) => a.fullDateTime.localeCompare(b.fullDateTime));

  // Generate results
  let rows = [];
  let totalCalls;
  let totalDurationSeconds;

  if (groupBy) {
    const groups = new Map();

    for (const record of records) {
      const key = getGroupKey(record.date, groupBy);
      if (!groups.has(key)) {
        groups.set(key, { calls: 0, durationSeconds: 0 });
      }
      const group = groups.get(key);
      group.calls++;
      group.durationSeconds += record.durationSeconds;
    }

    const sortedKeys = Array.from(groups.keys()).sort();

    totalCalls = 0;
    totalDurationSeconds = 0;

    for (const key of sortedKeys) {
      const group = groups.get(key);
      rows.push({
        receiver: '',
        date: key,
        duration: formatDuration(group.durationSeconds),
        durationSeconds: group.durationSeconds,
      });
      totalCalls += group.calls;
      totalDurationSeconds += group.durationSeconds;
    }
  } else {
    totalCalls = records.length;
    totalDurationSeconds = 0;

    for (const record of records) {
      rows.push({
        receiver: record.receiver,
        date: record.date,
        duration: record.durationFormatted,
        durationSeconds: record.durationSeconds,
      });
      totalDurationSeconds += record.durationSeconds;
    }
  }

  return {
    rows,
    summary: {
      totalCalls,
      placedCount,
      receivedCount,
      totalDuration: formatDuration(totalDurationSeconds),
      totalDurationSeconds,
      skipped,
    },
    headers: ['Receiver', 'Date', 'Duration'],
  };
}

// Generate CSV content
export function generateCallsCSV(result) {
  // Summary row at the top
  let csv = `"Total: ${result.summary.totalCalls} calls",,${result.summary.totalDuration}\n`;
  csv += '\n';
  csv += 'Receiver,Date,Duration\n';

  for (const row of result.rows) {
    const escapedReceiver = row.receiver.includes(',')
      ? `"${row.receiver}"`
      : row.receiver;
    csv += `${escapedReceiver},${row.date},${row.duration}\n`;
  }

  return csv;
}

