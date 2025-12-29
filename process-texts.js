#!/usr/bin/env node

/**
 * Google Voice Text Messages Processor
 * 
 * Processes HTML files from Google Takeout containing text message data.
 * Generates a CSV file with message records and summary statistics.
 * 
 * Usage:
 *   node process-texts.js [date-filter] [--group=<period>]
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
const OUTPUT_FILE = 'text-messages.csv';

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

// Extract receiver name/number from filename
function extractReceiver(filename) {
  const baseName = path.basename(filename, '.html');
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

// Parse a text message HTML file
function parseTextFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const filename = path.basename(filePath);
  
  const receiver = extractReceiver(filename);
  const dateStr = extractDateFromFilename(filename);
  
  if (!dateStr) {
    return null;
  }
  
  // Find all messages sent by "Me"
  // Pattern: <abbr class="fn" title="">Me</abbr></a></cite>:\n<q>MESSAGE</q>
  // We need to find messages where the sender is "Me"
  
  let messageCount = 0;
  let totalCharacters = 0;
  
  // Find all message blocks
  const messageBlocks = content.split('<div class="message">').slice(1);
  
  for (const block of messageBlocks) {
    // Check if this message is from "Me"
    // Pattern: <abbr class="fn" title="">Me</abbr>
    if (block.includes('>Me</abbr>') || block.includes('>Me<')) {
      messageCount++;
      
      // Extract the message content from <q>...</q>
      const qMatch = block.match(/<q>([^]*?)<\/q>/);
      if (qMatch) {
        // Decode HTML entities and count characters
        const messageContent = decodeHtmlEntities(qMatch[1]);
        totalCharacters += messageContent.length;
      }
    }
  }
  
  // If no messages from "Me", skip this file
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
    .replace(/&#8239;/g, ' ') // Narrow no-break space
    .replace(/&uuml;/g, 'ü')
    .replace(/&ouml;/g, 'ö')
    .replace(/&auml;/g, 'ä');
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
  
  console.log('Processing text messages...');
  console.log('Configuration:', config);
  
  // Find all text message HTML files
  const files = fs.readdirSync(CALLS_DIR)
    .filter(f => f.includes(' - Text -') && f.endsWith('.html'));
  
  console.log(`Found ${files.length} text message files`);
  
  // Process each file
  const records = [];
  let skipped = 0;
  
  for (const file of files) {
    const filePath = path.join(CALLS_DIR, file);
    const record = parseTextFile(filePath);
    
    if (!record) {
      skipped++;
      continue;
    }
    
    // Apply date filter
    if (!isDateInRange(record.date, config)) {
      continue;
    }
    
    records.push(record);
  }
  
  console.log(`Processed ${records.length} valid chats (skipped ${skipped} without messages from you)`);
  
  // Sort by date
  records.sort((a, b) => a.date.localeCompare(b.date));
  
  // Generate CSV
  let csvContent;
  let totalChats;
  let totalMessages;
  let totalCharacters;
  
  if (config.groupBy) {
    // Group records
    const groups = new Map();
    
    for (const record of records) {
      const key = getGroupKey(record.date, config.groupBy);
      if (!groups.has(key)) {
        groups.set(key, { chats: 0, messages: 0, characters: 0 });
      }
      const group = groups.get(key);
      group.chats++;
      group.messages += record.messageCount;
      group.characters += record.totalCharacters;
    }
    
    // Sort groups by date
    const sortedKeys = Array.from(groups.keys()).sort();
    
    // Calculate totals first
    totalChats = 0;
    totalMessages = 0;
    totalCharacters = 0;
    
    for (const key of sortedKeys) {
      const group = groups.get(key);
      totalChats += group.chats;
      totalMessages += group.messages;
      totalCharacters += group.characters;
    }
    
    // Calculate average characters per message
    const avgCharsPerMessage = totalMessages > 0 
      ? Math.round(totalCharacters / totalMessages) 
      : 0;
    
    // Build CSV with summary at top
    csvContent = `"Total: ${totalChats} chats","","${totalMessages} messages","Avg: ${avgCharsPerMessage} chars/msg"\n\n`;
    csvContent += 'Receiver,Date,Messages Sent,Total Characters\n';
    
    for (const key of sortedKeys) {
      const group = groups.get(key);
      csvContent += `,"${key}",${group.messages},${group.characters}\n`;
    }
  } else {
    // No grouping - individual records
    totalChats = records.length;
    totalMessages = 0;
    totalCharacters = 0;
    
    // Calculate totals first
    for (const record of records) {
      totalMessages += record.messageCount;
      totalCharacters += record.totalCharacters;
    }
    
    // Calculate average characters per message
    const avgCharsPerMessage = totalMessages > 0 
      ? Math.round(totalCharacters / totalMessages) 
      : 0;
    
    // Build CSV with summary at top
    csvContent = `"Total: ${totalChats} chats",,"${totalMessages} messages","Avg: ${avgCharsPerMessage} chars/msg"\n\n`;
    csvContent += 'Receiver,Date,Messages Sent,Total Characters\n';
    
    for (const record of records) {
      // Escape receiver name for CSV
      const escapedReceiver = record.receiver.includes(',') 
        ? `"${record.receiver}"` 
        : record.receiver;
      csvContent += `${escapedReceiver},${record.date},${record.messageCount},${record.totalCharacters}\n`;
    }
  }
  
  // Determine output filename
  let outputFileName = OUTPUT_FILE;
  if (config.year) {
    outputFileName = config.month 
      ? `text-messages-${config.year}-${config.month.toString().padStart(2, '0')}.csv`
      : `text-messages-${config.year}.csv`;
  }
  if (config.groupBy) {
    outputFileName = outputFileName.replace('.csv', `-${config.groupBy}.csv`);
  }
  
  // Write CSV file
  fs.writeFileSync(outputFileName, csvContent, 'utf8');
  
  console.log(`\nOutput written to: ${outputFileName}`);
  console.log(`Total chats: ${totalChats}`);
  console.log(`Total messages sent: ${totalMessages}`);
  console.log(`Total characters: ${totalCharacters}`);
  console.log(`Average characters per message: ${totalMessages > 0 ? Math.round(totalCharacters / totalMessages) : 0}`);
}

// Run
main();

