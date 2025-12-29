/**
 * Texts Processor - Browser version
 * Processes HTML files containing text message data
 */

// Decode common HTML entities
function decodeHtmlEntities(str) {
  return str
    .replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec))
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8239;/g, ' ')
    .replace(/&uuml;/g, 'ü')
    .replace(/&ouml;/g, 'ö')
    .replace(/&auml;/g, 'ä');
}

// Extract receiver name/number from filename
function extractReceiver(filename) {
  const baseName = filename.replace('.html', '').split('/').pop();
  const match = baseName.match(/^(.+?) - Text -/);
  return match ? match[1].trim() : 'Unknown';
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

// Parse a text message HTML file
function parseTextFile(filename, content) {
  const receiver = extractReceiver(filename);
  const dateStr = extractDateFromFilename(filename);

  if (!dateStr) {
    return null;
  }

  let messageCount = 0;
  let totalCharacters = 0;

  // Find all message blocks
  const messageBlocks = content.split('<div class="message">').slice(1);

  for (const block of messageBlocks) {
    // Check if this message is from "Me"
    if (block.includes('>Me</abbr>') || block.includes('>Me<')) {
      messageCount++;

      // Extract the message content from <q>...</q>
      const qMatch = block.match(/<q>([^]*?)<\/q>/);
      if (qMatch) {
        const messageContent = decodeHtmlEntities(qMatch[1]);
        totalCharacters += messageContent.length;
      }
    }
  }

  if (messageCount === 0) {
    return null;
  }

  return {
    receiver,
    date: dateStr,
    messageCount,
    totalCharacters,
  };
}

// Main processing function
export function processTexts(files, config = {}) {
  const { year = null, month = null, startDate = null, endDate = null, groupBy = null } = config;

  const filterConfig = { year, month, startDate, endDate };

  // Filter text files
  const textFiles = Object.entries(files).filter(([name]) =>
    name.includes(' - Text -') && name.endsWith('.html')
  );

  // Process each file
  const records = [];
  let skipped = 0;

  for (const [filename, content] of textFiles) {
    const record = parseTextFile(filename, content);

    if (!record) {
      skipped++;
      continue;
    }

    if (!isDateInRange(record.date, filterConfig)) {
      continue;
    }

    records.push(record);
  }

  // Sort by date
  records.sort((a, b) => a.date.localeCompare(b.date));

  // Generate results
  let rows = [];
  let totalChats;
  let totalMessages;
  let totalCharacters;

  if (groupBy) {
    const groups = new Map();

    for (const record of records) {
      const key = getGroupKey(record.date, groupBy);
      if (!groups.has(key)) {
        groups.set(key, { chats: 0, messages: 0, characters: 0 });
      }
      const group = groups.get(key);
      group.chats++;
      group.messages += record.messageCount;
      group.characters += record.totalCharacters;
    }

    const sortedKeys = Array.from(groups.keys()).sort();

    totalChats = 0;
    totalMessages = 0;
    totalCharacters = 0;

    for (const key of sortedKeys) {
      const group = groups.get(key);
      rows.push({
        receiver: '',
        date: key,
        messageCount: group.messages,
        totalCharacters: group.characters,
      });
      totalChats += group.chats;
      totalMessages += group.messages;
      totalCharacters += group.characters;
    }
  } else {
    totalChats = records.length;
    totalMessages = 0;
    totalCharacters = 0;

    for (const record of records) {
      rows.push({
        receiver: record.receiver,
        date: record.date,
        messageCount: record.messageCount,
        totalCharacters: record.totalCharacters,
      });
      totalMessages += record.messageCount;
      totalCharacters += record.totalCharacters;
    }
  }

  const avgCharsPerMessage = totalMessages > 0
    ? Math.round(totalCharacters / totalMessages)
    : 0;

  return {
    rows,
    summary: {
      totalChats,
      totalMessages,
      totalCharacters,
      avgCharsPerMessage,
      skipped,
    },
    headers: ['Receiver', 'Date', 'Messages Sent', 'Total Characters'],
  };
}

// Generate CSV content
export function generateTextsCSV(result) {
  // Summary row at the top
  let csv = `"Total: ${result.summary.totalChats} chats",,"${result.summary.totalMessages} messages","Avg: ${result.summary.avgCharsPerMessage} chars/msg"\n`;
  csv += '\n';
  csv += 'Receiver,Date,Messages Sent,Total Characters\n';

  for (const row of result.rows) {
    const escapedReceiver = row.receiver.includes(',')
      ? `"${row.receiver}"`
      : row.receiver;
    csv += `${escapedReceiver},${row.date},${row.messageCount},${row.totalCharacters}\n`;
  }

  return csv;
}

