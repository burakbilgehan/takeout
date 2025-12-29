#!/usr/bin/env node

/**
 * Google Voice Calls Processor
 *
 * Processes HTML files from Google Takeout containing call data (placed and received).
 * Generates a CSV file with call records and summary statistics.
 *
 * Usage:
 *   node process-calls.js [date-filter] [--group=<period>]
 *
 * Date filters:
 *   (no args)           - Process all files
 *   2024               - Process files from year 2024
 *   2024-03            - Process files from March 2024
 *   --start=2024-01-15 - Process files from Jan 15, 2024 onwards
 *   --end=2024-06-30   - Process files until Jun 30, 2024
 *   --start=... --end=... - Process files in date range
 *
 * Grouping:
 *   --group=daily      - Group results by day
 *   --group=weekly     - Group results by week
 *   --group=monthly    - Group results by month
 *   --group=yearly     - Group results by year
 */

const fs = require('fs');
const path = require('path');

// Configuration
const CALLS_DIR = path.join(__dirname, 'Calls');
const OUTPUT_FILE = 'calls.csv';

// Parse command line arguments
function parseArgs(args) {
  const config = {
    startDate: null,
    endDate: null,
    groupBy: null,
    year: null,
    month: null,
  };

  for (const arg of args) {
    if (arg.startsWith('--start=')) {
      config.startDate = new Date(arg.substring(8));
    } else if (arg.startsWith('--end=')) {
      config.endDate = new Date(arg.substring(6));
    } else if (arg.startsWith('--group=')) {
      const groupValue = arg.substring(8).toLowerCase();
      if (['daily', 'weekly', 'monthly', 'yearly'].includes(groupValue)) {
        config.groupBy = groupValue;
      } else {
        console.error(`Invalid group value: ${groupValue}. Use: daily, weekly, monthly, yearly`);
        process.exit(1);
      }
    } else if (/^\d{4}$/.test(arg)) {
      // Year only: e.g., "2024"
      config.year = parseInt(arg, 10);
    } else if (/^\d{4}-\d{2}$/.test(arg)) {
      // Year and month: e.g., "2024-03"
      const [year, month] = arg.split('-').map(Number);
      config.year = year;
      config.month = month;
    }
  }

  return config;
}

// Check if a date falls within the filter criteria
function isDateInRange(date, config) {
  const d = new Date(date);

  // Check year filter
  if (config.year !== null) {
    if (d.getFullYear() !== config.year) return false;
    if (config.month !== null && (d.getMonth() + 1) !== config.month) return false;
  }

  // Check start date
  if (config.startDate && d < config.startDate) return false;

  // Check end date
  if (config.endDate && d > config.endDate) return false;

  return true;
}

// Parse duration string from HTML (e.g., "PT16S" -> seconds, "PT1M30S" -> seconds)
function parseDuration(durationStr) {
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
function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

// Extract receiver name/number and call type from filename
function extractCallInfo(filename) {
  const baseName = path.basename(filename, '.html');

  // Try to match Placed or Received pattern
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

// Extract date from filename (fallback) or HTML content
function extractDateFromFilename(filename) {
  const match = filename.match(/(\d{4}-\d{2}-\d{2})T/);
  if (match) {
    return match[1];
  }
  return null;
}

// Parse a call HTML file (Placed or Received)
function parseCallFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const filename = path.basename(filePath);

  // Check if this is actually a placed/received call (not missed)
  if (content.includes('Missed call')) {
    return null;
  }

  // Extract duration
  const durationMatch = content.match(/<abbr class="duration" title="([^"]+)"/);
  if (!durationMatch) {
    // No duration means it's likely a missed/failed call
    return null;
  }

  // Extract date from HTML
  const dateMatch = content.match(/<abbr class="published" title="([^"]+)"/);
  let dateStr = null;
  let fullDateTime = null;

  if (dateMatch) {
    fullDateTime = dateMatch[1];
    // Extract YYYY-MM-DD from ISO date
    const isoMatch = fullDateTime.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      dateStr = isoMatch[1];
    }
  }

  // Fallback to filename date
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
    fullDateTime,
    durationSeconds,
    durationFormatted: formatDuration(durationSeconds),
  };
}

// Get group key based on grouping mode
function getGroupKey(dateStr, groupBy) {
  const date = new Date(dateStr);

  switch (groupBy) {
    case 'daily':
      return dateStr; // Already YYYY-MM-DD
    case 'weekly': {
      // Get the Monday of the week
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(date);
      monday.setDate(diff);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      return `${monday.toISOString().split('T')[0]} to ${sunday.toISOString().split('T')[0]}`;
    }
    case 'monthly':
      return dateStr.substring(0, 7); // YYYY-MM
    case 'yearly':
      return dateStr.substring(0, 4); // YYYY
    default:
      return null;
  }
}

// Main processing function
function main() {
  const args = process.argv.slice(2);
  const config = parseArgs(args);

  console.log('Processing calls (Placed & Received)...');
  console.log('Configuration:', config);

  // Find all Placed and Received call HTML files
  const files = fs.readdirSync(CALLS_DIR)
    .filter(f => (f.includes(' - Placed -') || f.includes(' - Received -')) && f.endsWith('.html'));

  console.log(`Found ${files.length} call files (Placed + Received)`);

  // Process each file
  const records = [];
  let skipped = 0;
  let placedCount = 0;
  let receivedCount = 0;

  for (const file of files) {
    const filePath = path.join(CALLS_DIR, file);
    const record = parseCallFile(filePath);

    if (!record) {
      skipped++;
      continue;
    }

    // Apply date filter
    if (!isDateInRange(record.date, config)) {
      continue;
    }

    records.push(record);

    if (record.type === 'Placed') placedCount++;
    if (record.type === 'Received') receivedCount++;
  }

  console.log(`Processed ${records.length} valid calls (${placedCount} placed, ${receivedCount} received, skipped ${skipped} without duration)`);

  // Sort by date
  records.sort((a, b) => a.fullDateTime.localeCompare(b.fullDateTime));

  // Generate CSV
  let csvContent;
  let totalCalls;
  let totalDurationSeconds;

  if (config.groupBy) {
    // Group records
    const groups = new Map();

    for (const record of records) {
      const key = getGroupKey(record.date, config.groupBy);
      if (!groups.has(key)) {
        groups.set(key, { calls: 0, durationSeconds: 0 });
      }
      const group = groups.get(key);
      group.calls++;
      group.durationSeconds += record.durationSeconds;
    }

    // Sort groups by date
    const sortedKeys = Array.from(groups.keys()).sort();

    // Calculate totals first
    totalCalls = 0;
    totalDurationSeconds = 0;
    for (const key of sortedKeys) {
      const group = groups.get(key);
      totalCalls += group.calls;
      totalDurationSeconds += group.durationSeconds;
    }

    // Build CSV with summary at top
    csvContent = `"Total: ${totalCalls} calls","","${formatDuration(totalDurationSeconds)}"\n\n`;
    csvContent += 'Receiver,Date,Duration\n';

    for (const key of sortedKeys) {
      const group = groups.get(key);
      csvContent += `,"${key}","${formatDuration(group.durationSeconds)}"\n`;
    }
  } else {
    // No grouping - individual records
    totalCalls = records.length;
    totalDurationSeconds = 0;

    // Calculate total duration first
    for (const record of records) {
      totalDurationSeconds += record.durationSeconds;
    }

    // Build CSV with summary at top
    csvContent = `"Total: ${totalCalls} calls",,${formatDuration(totalDurationSeconds)}\n\n`;
    csvContent += 'Receiver,Date,Duration\n';

    for (const record of records) {
      // Escape receiver name for CSV
      const escapedReceiver = record.receiver.includes(',')
        ? `"${record.receiver}"`
        : record.receiver;
      csvContent += `${escapedReceiver},${record.date},${record.durationFormatted}\n`;
    }
  }

  // Determine output filename
  let outputFileName = OUTPUT_FILE;
  if (config.year) {
    outputFileName = config.month
      ? `calls-${config.year}-${config.month.toString().padStart(2, '0')}.csv`
      : `calls-${config.year}.csv`;
  }
  if (config.groupBy) {
    outputFileName = outputFileName.replace('.csv', `-${config.groupBy}.csv`);
  }

  // Write CSV file
  fs.writeFileSync(outputFileName, csvContent, 'utf8');

  console.log(`\nOutput written to: ${outputFileName}`);
  console.log(`Total calls: ${totalCalls} (${placedCount} placed, ${receivedCount} received)`);
  console.log(`Total duration: ${formatDuration(totalDurationSeconds)}`);
}

// Run
main();

